// Gemini.app（com.google.GeminiMacOS）を非アクティブのまま Accessibility API で操作するドライバ。
// activate・キー送信・マウスクリック・クリップボードを一切使わず、利用者のフォーカスや IME に干渉しない。
#import <Cocoa/Cocoa.h>
#import <ApplicationServices/ApplicationServices.h>

static NSString *const kGeminiBundleId = @"com.google.GeminiMacOS";
static NSString *const kGeminiAppPath = @"/Applications/Gemini.app";

static id axAttr(AXUIElementRef el, CFStringRef name) {
    if (!el) return nil;
    CFTypeRef val = NULL;
    if (AXUIElementCopyAttributeValue(el, name, &val) == kAXErrorSuccess && val) {
        return CFBridgingRelease(val);
    }
    return nil;
}

static NSString *axStr(AXUIElementRef el, CFStringRef name) {
    id v = axAttr(el, name);
    if ([v isKindOfClass:[NSString class]]) return v;
    if ([v isKindOfClass:[NSNumber class]]) return [v stringValue];
    return @"";
}

static BOOL axBool(AXUIElementRef el, CFStringRef name) {
    id v = axAttr(el, name);
    if ([v isKindOfClass:[NSNumber class]]) return [v boolValue];
    return NO;
}

static NSArray *axChildren(AXUIElementRef el) {
    id v = axAttr(el, kAXChildrenAttribute);
    return [v isKindOfClass:[NSArray class]] ? v : @[];
}

static void emitJsonAndExit(NSDictionary *dict, int code) {
    NSError *err = nil;
    NSData *data = [NSJSONSerialization dataWithJSONObject:dict options:0 error:&err];
    if (!data) {
        printf("{\"ok\":false,\"code\":\"JSON_ENCODE_ERROR\"}\n");
        exit(code ? code : 1);
    }
    fwrite(data.bytes, 1, data.length, stdout);
    fwrite("\n", 1, 1, stdout);
    fflush(stdout);
    exit(code);
}

static void failWith(NSString *code, NSString *message, BOOL retryable, int exitCode) {
    emitJsonAndExit(@{
        @"ok": @NO,
        @"code": code ?: @"ERROR",
        @"error": message ?: @"",
        @"retryable": @(retryable)
    }, exitCode);
}

static id findMenuItem(AXUIElementRef axApp, NSString *barTitle, NSString *itemTitle) {
    id menuBarObj = axAttr(axApp, kAXMenuBarAttribute);
    if (!menuBarObj) return nil;
    for (id barItemObj in axChildren((__bridge AXUIElementRef)menuBarObj)) {
        AXUIElementRef barItem = (__bridge AXUIElementRef)barItemObj;
        if (![axStr(barItem, kAXTitleAttribute) isEqualToString:barTitle]) continue;
        for (id menuObj in axChildren(barItem)) {
            AXUIElementRef menu = (__bridge AXUIElementRef)menuObj;
            for (id itemObj in axChildren(menu)) {
                AXUIElementRef item = (__bridge AXUIElementRef)itemObj;
                if ([axStr(item, kAXTitleAttribute) isEqualToString:itemTitle]) {
                    return itemObj;
                }
            }
        }
    }
    return nil;
}

static id findById(id rootObj, NSString *wantId, int depth, BOOL inOutline) {
    if (!rootObj || depth > 15) return nil;
    AXUIElementRef root = (__bridge AXUIElementRef)rootObj;
    NSString *ident = axStr(root, CFSTR("AXIdentifier"));
    if ([ident isEqualToString:wantId]) return rootObj;
    NSString *role = axStr(root, kAXRoleAttribute);
    if ([role isEqualToString:@"AXRow"] && !inOutline) return nil;
    if ([role isEqualToString:@"AXScrollBar"]) return nil;
    BOOL nextOutline = inOutline || [role isEqualToString:@"AXOutline"] || [ident hasPrefix:@"sidebar"];
    for (id c in axChildren(root)) {
        id hit = findById(c, wantId, depth + 1, nextOutline);
        if (hit) return hit;
    }
    return nil;
}

static id findButtonByDesc(id rootObj, NSString *wantDesc, int depth) {
    if (!rootObj || depth > 12) return nil;
    AXUIElementRef root = (__bridge AXUIElementRef)rootObj;
    NSString *role = axStr(root, kAXRoleAttribute);
    if ([role isEqualToString:@"AXButton"] && [axStr(root, kAXDescriptionAttribute) isEqualToString:wantDesc]) {
        return rootObj;
    }
    if ([role isEqualToString:@"AXRow"] || [role isEqualToString:@"AXOutline"] || [role isEqualToString:@"AXScrollBar"]) return nil;
    for (id c in axChildren(root)) {
        id hit = findButtonByDesc(c, wantDesc, depth + 1);
        if (hit) return hit;
    }
    return nil;
}

static id findTextArea(id rootObj, int depth) {
    if (!rootObj || depth > 15) return nil;
    AXUIElementRef root = (__bridge AXUIElementRef)rootObj;
    NSString *ident = axStr(root, CFSTR("AXIdentifier"));
    if ([ident isEqualToString:@"content"] || [ident isEqualToString:@"ListColumn"] || [ident hasPrefix:@"sidebar."]) return nil;
    NSString *role = axStr(root, kAXRoleAttribute);
    if ([role isEqualToString:@"AXTextArea"]) return rootObj;
    if ([role isEqualToString:@"AXRow"] || [role isEqualToString:@"AXOutline"] || [role isEqualToString:@"AXScrollBar"]) return nil;
    for (id c in axChildren(root)) {
        id hit = findTextArea(c, depth + 1);
        if (hit) return hit;
    }
    return nil;
}

static BOOL isWindowBusy(id winObj) {
    if (!winObj) return NO;
    if (findById(winObj, @"stop_button", 1, NO) != nil) return YES;
    id paneBtn = findById(winObj, @"floating_work_pane_button", 1, NO);
    if (paneBtn) {
        NSString *desc = axStr((__bridge AXUIElementRef)paneBtn, kAXDescriptionAttribute);
        if (desc.length > 0 && ![desc isEqualToString:@"完了"] && ![desc isEqualToString:@"Completed"]) {
            return YES;
        }
    }
    return NO;
}

static void collectPopoverButtons(id rootObj, int depth, BOOL inPop, NSMutableArray *out) {
    if (!rootObj || depth > 15) return;
    AXUIElementRef root = (__bridge AXUIElementRef)rootObj;
    NSString *role = axStr(root, kAXRoleAttribute);
    if (inPop && [role isEqualToString:@"AXButton"]) {
        [out addObject:rootObj];
    }
    if ([role isEqualToString:@"AXRow"] || [role isEqualToString:@"AXOutline"] || [role isEqualToString:@"AXScrollBar"]) return;
    BOOL nextPop = inPop || [role isEqualToString:@"AXPopover"];
    for (id c in axChildren(root)) {
        collectPopoverButtons(c, depth + 1, nextPop, out);
    }
}

static id findPopoverCandidate(id winObj, NSString *connector) {
    NSMutableArray *btns = [NSMutableArray array];
    collectPopoverButtons(winObj, 1, NO, btns);
    NSString *needle = connector.lowercaseString;
    for (id b in btns) {
        AXUIElementRef el = (__bridge AXUIElementRef)b;
        NSString *desc = axStr(el, kAXDescriptionAttribute).lowercaseString;
        NSString *title = axStr(el, kAXTitleAttribute).lowercaseString;
        if ((needle.length > 0 && ([desc containsString:needle] || [title containsString:needle]))) {
            return b;
        }
    }
    for (id b in btns) {
        if (axBool((__bridge AXUIElementRef)b, kAXSelectedAttribute)) return b;
    }
    return nil;
}

// モデル選択（tab_stop_model_selector の一覧）。一覧のボタンは AXDescription に「説明、<番号> <モデル名>」か
// 「…、上限は …にリセットされます」（上限に達して使えない）を持つ。wants はカンマ区切りで、先に書いたものを優先する。
// 使えるものが無ければ送らずに失敗する（上限で黙って Hydrogen に落ちたまま実装させないため。2026-12-16）
static NSArray *modelButtons(id winObj) {
    NSMutableArray *btns = [NSMutableArray array];
    collectPopoverButtons(winObj, 1, NO, btns);
    NSMutableArray *out = [NSMutableArray array];
    for (id b in btns) {
        NSString *d = axStr((__bridge AXUIElementRef)b, kAXDescriptionAttribute);
        if ([d containsString:@"Hydrogen"] || [d containsString:@"Neon"] || [d containsString:@"Carbon"] || [d containsString:@"上限"]) [out addObject:b];
    }
    return out;
}

static NSDictionary *ensureModel(AXUIElementRef axApp, id winObj, NSString *wants) {
    id sel = findById(winObj, @"tab_stop_model_selector", 1, NO);
    if (!sel) failWith(@"MODEL_SELECTOR_NOT_FOUND", @"モデル選択のボタンが見つかりません", YES, 1);
    NSArray *btns = modelButtons(winObj);
    if (btns.count == 0) {
        AXUIElementPerformAction((__bridge AXUIElementRef)sel, kAXPressAction);
        for (int i = 0; i < 20 && btns.count == 0; i++) {
            [NSThread sleepForTimeInterval:0.15];
            winObj = [axAttr(axApp, kAXWindowsAttribute) firstObject];
            btns = modelButtons(winObj);
        }
    }
    if (btns.count == 0) failWith(@"MODEL_MENU_NOT_FOUND", @"モデルの一覧が開きません", YES, 1);
    NSMutableArray *avail = [NSMutableArray array];
    NSString *current = @"";
    for (id b in btns) {
        NSString *d = axStr((__bridge AXUIElementRef)b, kAXDescriptionAttribute);
        BOOL s = axBool((__bridge AXUIElementRef)b, kAXSelectedAttribute);
        if (s) current = d;
        [avail addObject:@{ @"description": d, @"selected": @(s) }];
    }
    id pick = nil; NSString *picked = @"";
    for (NSString *w in [wants componentsSeparatedByString:@","]) {
        NSString *want = [w stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceCharacterSet];
        if (want.length == 0) continue;
        for (id b in btns) {
            NSString *d = axStr((__bridge AXUIElementRef)b, kAXDescriptionAttribute);
            if ([d.lowercaseString containsString:want.lowercaseString] && ![d containsString:@"上限"]) { pick = b; picked = d; break; }
        }
        if (pick) break;
    }
    if (!pick) {
        // 一覧を閉じる（選択中のものを押し直す）
        for (id b in btns) if (axBool((__bridge AXUIElementRef)b, kAXSelectedAttribute)) { AXUIElementPerformAction((__bridge AXUIElementRef)b, kAXPressAction); break; }
        emitJsonAndExit(@{ @"ok": @NO, @"code": @"MODEL_UNAVAILABLE", @"message": [NSString stringWithFormat:@"指定のモデル（%@）が使えません。現在：%@", wants, current], @"retryable": @YES, @"models": avail }, 1);
    }
    AXUIElementPerformAction((__bridge AXUIElementRef)pick, kAXPressAction);
    [NSThread sleepForTimeInterval:0.3];
    return @{ @"model": picked, @"previous": current, @"models": avail };
}

static NSDictionary *parseConversationNode(AXUIElementRef el, NSString *ident, BOOL activeWindowBusy) {
    NSString *cid = [ident substringFromIndex:@"sidebar.conversation.".length];
    NSString *rawDesc = axStr(el, kAXDescriptionAttribute);
    BOOL selected = axBool(el, kAXSelectedAttribute);
    NSString *work = rawDesc ?: @"";
    NSString *state = @"idle";

    NSArray<NSArray<NSString *> *> *stateSuffixes = @[
        @[@"、処理中", @"running"],
        @[@", In progress", @"running"],
        @[@"、要確認", @"needs_attention"],
        @[@", Needs attention", @"needs_attention"],
        @[@"、準備完了", @"ready"],
        @[@", Ready", @"ready"],
    ];
    for (NSArray<NSString *> *pair in stateSuffixes) {
        if ([work hasSuffix:pair[0]]) {
            state = pair[1];
            work = [work substringToIndex:work.length - pair[0].length];
            break;
        }
    }

    BOOL pinned = NO;
    for (NSString *pinSuf in @[@"、固定済み", @", Pinned"]) {
        if ([work hasSuffix:pinSuf]) {
            pinned = YES;
            work = [work substringToIndex:work.length - pinSuf.length];
            break;
        }
    }

    // 開いている会話自身はサイドバーに「処理中」バッジが出ないことがあるため stop_button で補う
    if (selected && activeWindowBusy) {
        state = @"running";
    }

    return @{
        @"id": cid,
        @"title": work,
        @"pinned": @(pinned),
        @"state": state,
        @"selected": @(selected),
        @"rawDesc": rawDesc ?: @""
    };
}

static void collectConversations(id rootObj, int depth, BOOL inOutline, BOOL activeWindowBusy, NSMutableArray *out, NSMutableSet *seen) {
    if (!rootObj || depth > 16) return;
    AXUIElementRef root = (__bridge AXUIElementRef)rootObj;
    NSString *ident = axStr(root, CFSTR("AXIdentifier"));
    if ([ident hasPrefix:@"sidebar.conversation."]) {
        if (![seen containsObject:ident]) {
            [seen addObject:ident];
            [out addObject:parseConversationNode(root, ident, activeWindowBusy)];
        }
        return;
    }
    NSString *role = axStr(root, kAXRoleAttribute);
    if ([role isEqualToString:@"AXRow"] && !inOutline) return;
    if ([role isEqualToString:@"AXScrollBar"]) return;
    BOOL nextOutline = inOutline || [role isEqualToString:@"AXOutline"] || [ident hasPrefix:@"sidebar"] || [ident isEqualToString:@"ListColumn"];
    for (id c in axChildren(root)) {
        collectConversations(c, depth + 1, nextOutline, activeWindowBusy, out, seen);
    }
}

static void collectTranscriptTexts(id rootObj, int depth, NSMutableArray<NSString *> *lines) {
    if (!rootObj || depth > 28) return;
    AXUIElementRef root = (__bridge AXUIElementRef)rootObj;
    NSString *ident = axStr(root, CFSTR("AXIdentifier"));
    if ([ident isEqualToString:@"ListColumn"] || [ident hasPrefix:@"sidebar"] || [ident isEqualToString:@"chat.turnNavigationScrubber"]) return;
    NSString *role = axStr(root, kAXRoleAttribute);
    if ([role isEqualToString:@"AXScrollBar"] || [role isEqualToString:@"AXToolbar"] || [role isEqualToString:@"AXOutline"]) return;

    if (![role isEqualToString:@"AXButton"] && ![role isEqualToString:@"AXMenuButton"] && ![role isEqualToString:@"AXTextArea"]) {
        NSString *v = [axStr(root, kAXValueAttribute) stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        NSSet *noise = [NSSet setWithArray:@[
            @"missing value", @"開いた状態です", @"閉じた状態です",
            @"次はどうしますか？", @"タスクを割り当て", @"Gemini に相談",
            @"Gemini は AI であり、不正確な情報を表示することがあります。"
        ]];
        if (v.length > 0 && ![noise containsObject:v]) {
            if (lines.count == 0 || ![lines.lastObject isEqualToString:v]) {
                [lines addObject:v];
            }
        }
    }
    for (id c in axChildren(root)) {
        collectTranscriptTexts(c, depth + 1, lines);
    }
}

static NSRunningApplication *ensureGeminiRunning(BOOL allowLaunch) {
    NSRunningApplication *app = [NSRunningApplication runningApplicationsWithBundleIdentifier:kGeminiBundleId].firstObject;
    if (app || !allowLaunch) return app;

    NSURL *url = [NSURL fileURLWithPath:kGeminiAppPath];
    NSWorkspaceOpenConfiguration *cfg = [NSWorkspaceOpenConfiguration configuration];
    cfg.activates = NO;
    cfg.addsToRecentItems = NO;
    dispatch_semaphore_t sem = dispatch_semaphore_create(0);
    __block NSError *launchErr = nil;
    [NSWorkspace.sharedWorkspace openApplicationAtURL:url configuration:cfg completionHandler:^(NSRunningApplication * _Nullable __unused running, NSError * _Nullable error) {
        launchErr = error;
        dispatch_semaphore_signal(sem);
    }];
    dispatch_semaphore_wait(sem, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(10 * NSEC_PER_SEC)));
    if (launchErr) {
        failWith(@"LAUNCH_FAILED", launchErr.localizedDescription, YES, 1);
    }
    for (int i = 0; i < 40; i++) {
        [NSThread sleepForTimeInterval:0.25];
        app = [NSRunningApplication runningApplicationsWithBundleIdentifier:kGeminiBundleId].firstObject;
        if (app) break;
    }
    return app;
}

static id ensureMainWindow(AXUIElementRef axApp, NSRunningApplication *frontBefore) {
    NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
    if (wins.count == 0) {
        id openItem = findMenuItem(axApp, @"ファイル", @"チャットを新規作成");
        if (!openItem) openItem = findMenuItem(axApp, @"ファイル", @"アプリを開く");
        if (openItem) {
            AXUIElementPerformAction((__bridge AXUIElementRef)openItem, kAXPressAction);
            for (int i = 0; i < 30; i++) {
                [NSThread sleepForTimeInterval:0.2];
                wins = axAttr(axApp, kAXWindowsAttribute);
                if (wins.count > 0) break;
            }
            // 窓が0枚の状態からの初回生成時だけ OS が前面化した場合、元のアプリへ即座に戻す
            if (frontBefore && ![frontBefore.bundleIdentifier isEqualToString:kGeminiBundleId]) {
                NSRunningApplication *nowFront = NSWorkspace.sharedWorkspace.frontmostApplication;
                if ([nowFront.bundleIdentifier isEqualToString:kGeminiBundleId]) {
                    [frontBefore activateWithOptions:0];
                }
            }
        }
    }
    if (wins.count == 0) return nil;
    id winObj = wins.firstObject;
    AXUIElementRef win = (__bridge AXUIElementRef)winObj;
    if (axBool(win, kAXMinimizedAttribute)) {
        AXUIElementSetAttributeValue(win, kAXMinimizedAttribute, kCFBooleanFalse);
        [NSThread sleepForTimeInterval:0.3];
        wins = axAttr(axApp, kAXWindowsAttribute);
        winObj = wins.firstObject;
    }
    return winObj;
}

static id ensureSidebarExpanded(AXUIElementRef axApp, id winObj) {
    if (!winObj) return nil;
    id listCol = findById(winObj, @"ListColumn", 1, NO);
    if (listCol) return winObj;
    id toggleBtn = findById(winObj, @"sidebar_toggle", 1, NO);
    if (!toggleBtn) toggleBtn = findMenuItem(axApp, @"表示", @"サイドバーを切り替え");
    if (toggleBtn) {
        AXUIElementPerformAction((__bridge AXUIElementRef)toggleBtn, kAXPressAction);
        for (int i = 0; i < 15; i++) {
            [NSThread sleepForTimeInterval:0.15];
            NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
            winObj = wins.firstObject;
            if (findById(winObj, @"ListColumn", 1, NO)) break;
        }
    }
    return winObj;
}

static double secondsSinceUserInput(void) {
    return (double)CGEventSourceSecondsSinceLastEventType(kCGEventSourceStateCombinedSessionState, kCGAnyInputEventType);
}

static void checkUserInterferenceGuard(NSRunningApplication *app, id winObj, BOOL force) {
    if (force || !app.isActive) return;
    id boxObj = findTextArea(winObj, 1);
    NSString *draft = boxObj ? axStr((__bridge AXUIElementRef)boxObj, kAXValueAttribute) : @"";
    double idleSec = secondsSinceUserInput();
    if (draft.length > 0 || idleSec < 4.0) {
        failWith(@"USER_ACTIVE_IN_GEMINI",
                 [NSString stringWithFormat:@"利用者が Gemini.app を直接操作中です（下書き %lu 文字, 無操作 %.1f 秒）",
                  (unsigned long)draft.length, idleSec],
                 YES, 75);
    }
}

static void setCursorToEnd(AXUIElementRef box, NSUInteger len) {
    CFRange range = CFRangeMake((CFIndex)len, 0);
    AXValueRef val = AXValueCreate(kAXValueCFRangeType, &range);
    if (val) {
        AXUIElementSetAttributeValue(box, kAXSelectedTextRangeAttribute, val);
        CFRelease(val);
    }
}

static void attachConnectorAndMessage(AXUIElementRef axApp, NSString *connector, NSString *messageText) {
    NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
    id winObj = wins.firstObject;
    id boxObj = findTextArea(winObj, 1);
    if (!boxObj) failWith(@"NO_TEXTAREA", @"入力欄（AXTextArea）が見つかりません", YES, 1);

    AXUIElementRef box = (__bridge AXUIElementRef)boxObj;
    NSString *existing = axStr(box, kAXValueAttribute);
    if (existing.length > 0) {
        failWith(@"DRAFT_EXISTS", @"入力欄に送信前の下書きが残っているため中断しました", YES, 75);
    }

    NSString *expectedPrefix = @"";
    if (connector.length > 0) {
        AXUIElementSetAttributeValue(box, kAXFocusedAttribute, kCFBooleanTrue);
        NSString *mention = [NSString stringWithFormat:@"@%@", connector];
        AXError es = AXUIElementSetAttributeValue(box, kAXSelectedTextAttribute, (__bridge CFTypeRef)mention);
        if (es != kAXErrorSuccess) {
            failWith(@"AX_WRITE_FAILED", @"@コネクタの入力に失敗しました", YES, 1);
        }

        id candObj = nil;
        for (int i = 0; i < 30; i++) {
            [NSThread sleepForTimeInterval:0.15];
            wins = axAttr(axApp, kAXWindowsAttribute);
            winObj = wins.firstObject;
            candObj = findPopoverCandidate(winObj, connector);
            if (candObj) break;
        }
        if (!candObj) {
            AXUIElementSetAttributeValue(box, kAXValueAttribute, CFSTR(""));
            failWith(@"CONNECTOR_POPOVER_NOT_FOUND",
                     [NSString stringWithFormat:@"@%@ の候補ポップオーバーが出ませんでした", connector],
                     YES, 1);
        }
        AXUIElementPerformAction((__bridge AXUIElementRef)candObj, kAXPressAction);

        expectedPrefix = [NSString stringWithFormat:@"@%@ ", connector];
        BOOL pillBound = NO;
        for (int i = 0; i < 20; i++) {
            [NSThread sleepForTimeInterval:0.15];
            wins = axAttr(axApp, kAXWindowsAttribute);
            winObj = wins.firstObject;
            boxObj = findTextArea(winObj, 1);
            if (boxObj) {
                NSString *v = axStr((__bridge AXUIElementRef)boxObj, kAXValueAttribute);
                if ([v hasPrefix:expectedPrefix]) {
                    pillBound = YES;
                    break;
                }
            }
        }
        if (!pillBound) {
            if (boxObj) AXUIElementSetAttributeValue((__bridge AXUIElementRef)boxObj, kAXValueAttribute, CFSTR(""));
            failWith(@"CONNECTOR_BIND_FAILED",
                     [NSString stringWithFormat:@"@%@ の選択後に入力欄へ反映されませんでした", connector],
                     YES, 1);
        }
    }

    wins = axAttr(axApp, kAXWindowsAttribute);
    winObj = wins.firstObject;
    boxObj = findTextArea(winObj, 1);
    if (!boxObj) failWith(@"NO_TEXTAREA", @"コネクタ選択後に入力欄を見失いました", YES, 1);
    box = (__bridge AXUIElementRef)boxObj;

    NSString *curVal = axStr(box, kAXValueAttribute);
    setCursorToEnd(box, curVal.length);
    AXError em = AXUIElementSetAttributeValue(box, kAXSelectedTextAttribute, (__bridge CFTypeRef)messageText);
    if (em != kAXErrorSuccess) {
        AXUIElementSetAttributeValue(box, kAXValueAttribute, CFSTR(""));
        failWith(@"AX_MESSAGE_WRITE_FAILED", @"本文の入力に失敗しました", YES, 1);
    }

    NSString *expectedFull = [expectedPrefix stringByAppendingString:messageText];
    BOOL matched = NO;
    NSString *lastVal = @"";
    for (int i = 0; i < 15; i++) {
        [NSThread sleepForTimeInterval:0.12];
        lastVal = axStr(box, kAXValueAttribute);
        if ([lastVal isEqualToString:expectedFull]) {
            matched = YES;
            break;
        }
    }
    if (!matched) {
        AXUIElementSetAttributeValue(box, kAXValueAttribute, CFSTR(""));
        failWith(@"COMPOSER_TEXT_MISMATCH",
                 [NSString stringWithFormat:@"入力欄の文字列が一致しません（期待 %lu 文字 / 実際 %lu 文字）",
                  (unsigned long)expectedFull.length, (unsigned long)lastVal.length],
                 YES, 1);
    }

    id sendBtnObj = nil;
    for (int i = 0; i < 20; i++) {
        wins = axAttr(axApp, kAXWindowsAttribute);
        winObj = wins.firstObject;
        sendBtnObj = findById(winObj, @"send_button", 1, NO);
        if (sendBtnObj && axBool((__bridge AXUIElementRef)sendBtnObj, kAXEnabledAttribute)) break;
        sendBtnObj = nil;
        [NSThread sleepForTimeInterval:0.12];
    }
    if (!sendBtnObj) {
        AXUIElementSetAttributeValue(box, kAXValueAttribute, CFSTR(""));
        failWith(@"SEND_BUTTON_UNAVAILABLE", @"送信ボタン（send_button）が有効になりませんでした", YES, 1);
    }

    AXError ep = AXUIElementPerformAction((__bridge AXUIElementRef)sendBtnObj, kAXPressAction);
    if (ep != kAXErrorSuccess) {
        failWith(@"SEND_PRESS_FAILED", @"送信ボタンの押下に失敗しました", YES, 1);
    }
}

static NSString *readMessageFile(NSString *path) {
    if (path.length == 0) failWith(@"INVALID_ARGS", @"--message-file が必要です", NO, 2);
    NSError *err = nil;
    NSString *raw = [NSString stringWithContentsOfFile:path encoding:NSUTF8StringEncoding error:&err];
    if (!raw) failWith(@"FILE_READ_ERROR", err.localizedDescription ?: @"ファイルを読めません", NO, 2);
    raw = [raw stringByReplacingOccurrencesOfString:@"\r\n" withString:@"\n"];
    raw = [raw stringByReplacingOccurrencesOfString:@"\r" withString:@"\n"];
    raw = [raw stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
    if (raw.length == 0) failWith(@"EMPTY_MESSAGE", @"送信本文が空です", NO, 2);
    return raw;
}

static NSDictionary *buildStatusSnapshot(NSRunningApplication *app, id winObj) {
    BOOL activeWindowBusy = isWindowBusy(winObj);
    id boxObj = findTextArea(winObj, 1);
    NSString *boxDesc = boxObj ? axStr((__bridge AXUIElementRef)boxObj, kAXDescriptionAttribute) : @"";
    NSString *boxVal = boxObj ? axStr((__bridge AXUIElementRef)boxObj, kAXValueAttribute) : @"";
    NSString *mode = ([boxDesc isEqualToString:@"タスクを割り当て"] || [boxDesc isEqualToString:@"Assign a task"]) ? @"task" : @"chat";

    NSMutableArray *convs = [NSMutableArray array];
    NSMutableSet *seen = [NSMutableSet set];
    collectConversations(winObj, 1, NO, activeWindowBusy, convs, seen);

    NSString *selectedId = @"";
    for (NSDictionary *c in convs) {
        if ([c[@"selected"] boolValue]) {
            selectedId = c[@"id"];
            break;
        }
    }

    NSRunningApplication *front = NSWorkspace.sharedWorkspace.frontmostApplication;
    return @{
        @"ok": @YES,
        @"running": @YES,
        @"pid": @(app.processIdentifier),
        @"isActive": @(app.isActive),
        @"isHidden": @(app.isHidden),
        @"secondsSinceUserInput": @(secondsSinceUserInput()),
        @"frontmostApp": front.bundleIdentifier ?: @"",
        @"windowTitle": winObj ? axStr((__bridge AXUIElementRef)winObj, kAXTitleAttribute) : @"",
        @"selectedConversationId": selectedId,
        @"activeWindowBusy": @(activeWindowBusy),
        @"composerMode": mode,
        @"composerPlaceholder": boxDesc,
        @"composerDraftLength": @(boxVal.length),
        @"conversations": convs
    };
}

static BOOL openConversationById(AXUIElementRef axApp, NSString *convId) {
    NSString *fullId = [convId hasPrefix:@"sidebar.conversation."] ? convId : [@"sidebar.conversation." stringByAppendingString:convId];
    NSString *shortId = [convId hasPrefix:@"sidebar.conversation."] ? [convId substringFromIndex:@"sidebar.conversation.".length] : convId;

    NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
    id winObj = ensureSidebarExpanded(axApp, wins.firstObject);
    id rowBtn = findById(winObj, fullId, 1, NO);
    if (!rowBtn) return NO;

    if (!axBool((__bridge AXUIElementRef)rowBtn, kAXSelectedAttribute)) {
        AXUIElementPerformAction((__bridge AXUIElementRef)rowBtn, kAXPressAction);
        for (int i = 0; i < 30; i++) {
            [NSThread sleepForTimeInterval:0.15];
            wins = axAttr(axApp, kAXWindowsAttribute);
            winObj = wins.firstObject;
            id checkBtn = findById(winObj, fullId, 1, NO);
            if (checkBtn && axBool((__bridge AXUIElementRef)checkBtn, kAXSelectedAttribute) && findTextArea(winObj, 1) != nil) {
                return YES;
            }
        }
    }
    (void)shortId;
    return YES;
}

// 「使用量上限」の設定の窓が前に出ていると、先頭の窓をチャットとして扱えず NEW_CHAT_TIMEOUT を繰り返す
// （2026-12-23・24。15分止まった）。操作の前に閉じる。閉じるのはこの題の窓だけ
static void closeUsageLimitWindow(AXUIElementRef axApp) {
    NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
    for (id w in wins) {
        NSString *title = axStr((__bridge AXUIElementRef)w, kAXTitleAttribute);
        if (![title isEqualToString:@"使用量上限"]) continue;
        id button = axAttr((__bridge AXUIElementRef)w, kAXCloseButtonAttribute);
        if (button) AXUIElementPerformAction((__bridge AXUIElementRef)button, kAXPressAction);
        [NSThread sleepForTimeInterval:0.3];
    }
}

int main(int argc, const char * argv[]) {
    @autoreleasepool {
        if (!AXIsProcessTrusted()) {
            failWith(@"AX_NOT_TRUSTED", @"macOS のアクセシビリティ権限が許可されていません", NO, 1);
        }
        if (argc < 2) {
            failWith(@"USAGE", @"使い方: gemini-ax <status|new|send|read> [options]", NO, 2);
        }

        NSString *cmd = [NSString stringWithUTF8String:argv[1]];
        NSString *connector = @"gemini-Mymcp";
        NSString *convId = @"";
        NSString *msgFile = @"";
        BOOL restore = NO;
        BOOL force = NO;
        NSString *model = @"";

        for (int i = 2; i < argc; i++) {
            NSString *arg = [NSString stringWithUTF8String:argv[i]];
            if ([arg isEqualToString:@"--connector"] && i + 1 < argc) {
                connector = [NSString stringWithUTF8String:argv[++i]];
            } else if ([arg isEqualToString:@"--no-connector"]) {
                connector = @"";
            } else if ([arg isEqualToString:@"--conversation"] && i + 1 < argc) {
                convId = [NSString stringWithUTF8String:argv[++i]];
            } else if ([arg isEqualToString:@"--message-file"] && i + 1 < argc) {
                msgFile = [NSString stringWithUTF8String:argv[++i]];
            } else if ([arg isEqualToString:@"--restore"]) {
                restore = YES;
            } else if ([arg isEqualToString:@"--force"]) {
                force = YES;
            } else if ([arg isEqualToString:@"--model"] && i + 1 < argc) {
                model = [NSString stringWithUTF8String:argv[++i]];
            }
        }

        NSRunningApplication *frontBefore = NSWorkspace.sharedWorkspace.frontmostApplication;

        if ([cmd isEqualToString:@"status"]) {
            NSRunningApplication *app = ensureGeminiRunning(NO);
            if (!app) {
                emitJsonAndExit(@{
                    @"ok": @YES,
                    @"running": @NO,
                    @"conversations": @[]
                }, 0);
            }
            AXUIElementRef axApp = AXUIElementCreateApplication(app.processIdentifier);
            NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
            id winObj = wins.firstObject;
            if (winObj) winObj = ensureSidebarExpanded(axApp, winObj);
            NSDictionary *snap = buildStatusSnapshot(app, winObj);
            CFRelease(axApp);
            emitJsonAndExit(snap, 0);
        }

        NSRunningApplication *app = ensureGeminiRunning(YES);
        if (!app) failWith(@"GEMINI_NOT_RUNNING", @"Gemini.app を起動できませんでした", YES, 1);
        AXUIElementRef axApp = AXUIElementCreateApplication(app.processIdentifier);
        closeUsageLimitWindow(axApp);
        id winObj = ensureMainWindow(axApp, frontBefore);
        if (!winObj) {
            CFRelease(axApp);
            failWith(@"NO_WINDOW", @"Gemini.app のウインドウを取得できませんでした（別のデスクトップやフルスクリーンの画面にいると見えない。ターミナルをフルスクリーンにせず、Gemini と同じデスクトップに置く）", YES, 1);
        }
        winObj = ensureSidebarExpanded(axApp, winObj);

        if ([cmd isEqualToString:@"model"]) {
            NSDictionary *info = ensureModel(axApp, winObj, model.length > 0 ? model : @"Neon");
            CFRelease(axApp);
            emitJsonAndExit(@{ @"ok": @YES, @"model": info[@"model"], @"previous": info[@"previous"], @"models": info[@"models"] }, 0);
        }

        if ([cmd isEqualToString:@"new"]) {
            NSString *messageText = readMessageFile(msgFile);
            checkUserInterferenceGuard(app, winObj, force);

            NSDictionary *beforeSnap = buildStatusSnapshot(app, winObj);
            NSString *origSelected = beforeSnap[@"selectedConversationId"];
            NSMutableSet<NSString *> *beforeIds = [NSMutableSet set];
            for (NSDictionary *c in beforeSnap[@"conversations"]) {
                [beforeIds addObject:c[@"id"]];
            }

            id newMenu = findMenuItem(axApp, @"ファイル", @"チャットを新規作成");
            if (!newMenu) newMenu = findButtonByDesc(winObj, @"新しいチャット", 1);
            if (!newMenu) newMenu = findById(winObj, @"collapsed_toolbar_new_chat_button", 1, NO);
            if (!newMenu) {
                CFRelease(axApp);
                failWith(@"NEW_CHAT_CONTROL_NOT_FOUND", @"新規チャット作成メニューが見つかりません", YES, 1);
            }
            AXUIElementPerformAction((__bridge AXUIElementRef)newMenu, kAXPressAction);

            BOOL openedNew = NO;
            for (int i = 0; i < 40; i++) {
                [NSThread sleepForTimeInterval:0.15];
                NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
                winObj = wins.firstObject;
                NSString *wt = axStr((__bridge AXUIElementRef)winObj, kAXTitleAttribute);
                if (([wt containsString:@"新しいチャット"] || [wt containsString:@"New chat"]) && findTextArea(winObj, 1) != nil) {
                    openedNew = YES;
                    break;
                }
            }
            if (!openedNew) {
                CFRelease(axApp);
                failWith(@"NEW_CHAT_TIMEOUT", @"新しいチャット画面に切り替わりませんでした", YES, 1);
            }

            // タスクモードへ切り替える（既にタスクを割り当てなら押さない）
            id boxObj = findTextArea(winObj, 1);
            NSString *boxDesc = boxObj ? axStr((__bridge AXUIElementRef)boxObj, kAXDescriptionAttribute) : @"";
            if (![boxDesc isEqualToString:@"タスクを割り当て"] && ![boxDesc isEqualToString:@"Assign a task"]) {
                id assignBtn = findById(winObj, @"chat-input-mode-assign", 1, NO);
                if (assignBtn) {
                    AXUIElementPerformAction((__bridge AXUIElementRef)assignBtn, kAXPressAction);
                    for (int i = 0; i < 20; i++) {
                        [NSThread sleepForTimeInterval:0.15];
                        NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
                        winObj = wins.firstObject;
                        boxObj = findTextArea(winObj, 1);
                        boxDesc = boxObj ? axStr((__bridge AXUIElementRef)boxObj, kAXDescriptionAttribute) : @"";
                        if ([boxDesc isEqualToString:@"タスクを割り当て"] || [boxDesc isEqualToString:@"Assign a task"]) break;
                    }
                }
            }

            NSDictionary *modelInfo = model.length > 0 ? ensureModel(axApp, [axAttr(axApp, kAXWindowsAttribute) firstObject], model) : @{};
            attachConnectorAndMessage(axApp, connector, messageText);

            // 送信後にサーバーから採番される sidebar.conversation.c_<hex> を捕捉する
            NSString *newConvId = @"";
            NSString *finalTitle = @"";
            for (int i = 0; i < 75; i++) {
                [NSThread sleepForTimeInterval:0.2];
                NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
                winObj = wins.firstObject;
                NSDictionary *afterSnap = buildStatusSnapshot(app, winObj);
                finalTitle = afterSnap[@"windowTitle"];
                NSString *selId = afterSnap[@"selectedConversationId"];
                if (selId.length > 0 && ![beforeIds containsObject:selId]) {
                    newConvId = selId;
                    break;
                }
                for (NSDictionary *c in afterSnap[@"conversations"]) {
                    if (![beforeIds containsObject:c[@"id"]]) {
                        newConvId = c[@"id"];
                        break;
                    }
                }
                if (newConvId.length > 0) break;
            }

            if (restore && origSelected.length > 0 && !app.isActive) {
                [NSThread sleepForTimeInterval:0.4];
                openConversationById(axApp, origSelected);
            }

            NSRunningApplication *frontAfter = NSWorkspace.sharedWorkspace.frontmostApplication;
            BOOL preserved = [frontBefore.bundleIdentifier isEqualToString:frontAfter.bundleIdentifier];
            CFRelease(axApp);
            emitJsonAndExit(@{
                @"ok": @YES,
                @"conversationId": newConvId,
                @"model": modelInfo[@"model"] ?: @"",
                @"windowTitle": finalTitle ?: @"",
                @"geminiIsActive": @(app.isActive),
                @"frontmostPreserved": @(preserved)
            }, 0);
        }

        if ([cmd isEqualToString:@"send"]) {
            if (convId.length == 0) {
                CFRelease(axApp);
                failWith(@"INVALID_ARGS", @"--conversation <c_id> が必要です", NO, 2);
            }
            NSString *shortId = [convId hasPrefix:@"sidebar.conversation."] ? [convId substringFromIndex:@"sidebar.conversation.".length] : convId;
            NSString *messageText = readMessageFile(msgFile);
            checkUserInterferenceGuard(app, winObj, force);

            NSDictionary *snap = buildStatusSnapshot(app, winObj);
            NSString *origSelected = snap[@"selectedConversationId"];
            NSDictionary *targetMeta = nil;
            for (NSDictionary *c in snap[@"conversations"]) {
                if ([c[@"id"] isEqualToString:shortId]) {
                    targetMeta = c;
                    break;
                }
            }
            if (!targetMeta) {
                CFRelease(axApp);
                failWith(@"CONVERSATION_NOT_FOUND",
                         [NSString stringWithFormat:@"サイドバーに会話 %@ が見つかりません", shortId],
                         NO, 1);
            }
            if ([targetMeta[@"state"] isEqualToString:@"running"]) {
                CFRelease(axApp);
                failWith(@"CONVERSATION_RUNNING",
                         [NSString stringWithFormat:@"会話 %@ は現在処理中です", shortId],
                         YES, 75);
            }

            if (!openConversationById(axApp, shortId)) {
                CFRelease(axApp);
                failWith(@"OPEN_CONVERSATION_FAILED",
                         [NSString stringWithFormat:@"会話 %@ を開けませんでした", shortId],
                         YES, 1);
            }

            [NSThread sleepForTimeInterval:0.3];
            NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
            winObj = wins.firstObject;
            if (isWindowBusy(winObj)) {
                CFRelease(axApp);
                failWith(@"CONVERSATION_RUNNING",
                         [NSString stringWithFormat:@"会話 %@ はまだ動作中です", shortId],
                         YES, 75);
            }

            NSDictionary *modelInfo = model.length > 0 ? ensureModel(axApp, [axAttr(axApp, kAXWindowsAttribute) firstObject], model) : @{};
            attachConnectorAndMessage(axApp, connector, messageText);

            // 送信完了（入力欄が空になるか stop_button が出る）まで待つ
            for (int i = 0; i < 25; i++) {
                [NSThread sleepForTimeInterval:0.15];
                wins = axAttr(axApp, kAXWindowsAttribute);
                winObj = wins.firstObject;
                id boxObj = findTextArea(winObj, 1);
                NSString *v = boxObj ? axStr((__bridge AXUIElementRef)boxObj, kAXValueAttribute) : @"";
                if (v.length == 0 || isWindowBusy(winObj)) break;
            }

            NSString *winTitle = axStr((__bridge AXUIElementRef)winObj, kAXTitleAttribute);
            if (restore && origSelected.length > 0 && ![origSelected isEqualToString:shortId] && !app.isActive) {
                [NSThread sleepForTimeInterval:0.4];
                openConversationById(axApp, origSelected);
            }

            NSRunningApplication *frontAfter = NSWorkspace.sharedWorkspace.frontmostApplication;
            BOOL preserved = [frontBefore.bundleIdentifier isEqualToString:frontAfter.bundleIdentifier];
            CFRelease(axApp);
            emitJsonAndExit(@{
                @"ok": @YES,
                @"model": modelInfo[@"model"] ?: @"",
                @"conversationId": shortId,
                @"windowTitle": winTitle ?: @"",
                @"geminiIsActive": @(app.isActive),
                @"frontmostPreserved": @(preserved)
            }, 0);
        }

        if ([cmd isEqualToString:@"read"]) {
            checkUserInterferenceGuard(app, winObj, force);
            NSDictionary *snap = buildStatusSnapshot(app, winObj);
            NSString *origSelected = snap[@"selectedConversationId"];
            NSString *shortId = convId;
            if ([shortId hasPrefix:@"sidebar.conversation."]) {
                shortId = [shortId substringFromIndex:@"sidebar.conversation.".length];
            }
            if (shortId.length > 0 && ![origSelected isEqualToString:shortId]) {
                if (!openConversationById(axApp, shortId)) {
                    CFRelease(axApp);
                    failWith(@"CONVERSATION_NOT_FOUND",
                             [NSString stringWithFormat:@"会話 %@ が見つかりません", shortId],
                             NO, 1);
                }
                [NSThread sleepForTimeInterval:0.4];
            } else if (shortId.length == 0) {
                shortId = origSelected;
            }

            NSArray *wins = axAttr(axApp, kAXWindowsAttribute);
            winObj = wins.firstObject;
            NSMutableArray<NSString *> *lines = [NSMutableArray array];
            collectTranscriptTexts(winObj, 1, lines);
            NSString *winTitle = axStr((__bridge AXUIElementRef)winObj, kAXTitleAttribute);
            BOOL busy = isWindowBusy(winObj);

            if (restore && origSelected.length > 0 && ![origSelected isEqualToString:shortId] && !app.isActive) {
                openConversationById(axApp, origSelected);
            }

            CFRelease(axApp);
            emitJsonAndExit(@{
                @"ok": @YES,
                @"conversationId": shortId ?: @"",
                @"windowTitle": winTitle ?: @"",
                @"busy": @(busy),
                @"lines": lines,
                @"text": [lines componentsJoinedByString:@"\n"]
            }, 0);
        }

        CFRelease(axApp);
        failWith(@"UNKNOWN_CMD", [NSString stringWithFormat:@"不明なサブコマンド: %@", cmd], NO, 2);
    }
    return 0;
}
