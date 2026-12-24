// smoke パート1955（LM17 u02：LM17-02・04・06・08・10・12 ＋ onKourinFiredTurn / TargetFilter.onKourinFiredThisTurn）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RED = "LM17-02" // 七月幼帝ジュライア・キッズ（赤・コスト5・Lv2=3）
const PURPLE = "LM17-04" // 十月幼騎ホロゥ・ウェイン・キッズ（紫・コスト5・Lv2=3）
const GREEN = "LM17-06" // 五月幼王ロビン・キッズ（緑・コスト5・Lv2=3）
const WHITE = "LM17-08" // 六月幼女神ユノー・キッズ（白・コスト5・Lv2=3）
const YELLOW = "LM17-10" // 十一月幼姫 万霊カグラ・キッズ（黄・コスト5・Lv2=3）
const BLUE = "LM17-12" // 九月幼聖ムーン・ジェナーロ・キッズ（青・コスト5・Lv2=3）

const K_RED = "BS40-CP04" // 煌龍皇エグゼシードラゴン（赤・コスト8・煌臨:コスト5以上・煌臨時1ドロー＆BP+10000）
const K_PURPLE = "BS40-CP05" // 大賢蛇アガスティア（紫・コスト8・煌臨:コスト5以上・煌臨時1ドロー＆BP+10000）
const K_GREEN = "BS40-CP06" // 双剣皇ジャックビット（緑・コスト8・煌臨:コスト5以上・煌臨時1コア＆BP+10000）
const K_WHITE = "BS40-CP07" // 防衛皇ガンドバイソン（白・コスト8・煌臨:コスト5以上・煌臨時1コア＆BP+10000）
const K_YELLOW = "BS40-CP08" // 奇術天使マルチェル（黄・コスト8・煌臨:コスト5以上・煌臨時1ドロー＆BP+10000）
const K_BLUE = "BS40-CP09" // 牙闘王ボアルダラス（青・コスト8・煌臨:コスト5以上・煌臨時1コア＆BP+10000）

const K_RED_SUMMON = "BS40-008" // 煌速龍マッハドラゴン（赤・コスト6・十冠・煌臨:コスト3以上）
const K_RED_PICK = "BS40-009" // 煌刃皇セブンソードタイガー（赤・コスト7・煌臨:コスト4以上・煌臨時BP7000以下1体破壊＋トラッシュコア回収）
const OTHER_FREE = "P16-22" // 十冠召喚で手札から無償召喚できる別名スピリット
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RED).name === "七月幼帝ジュライア・キッズ" && getCard(RED).colors.includes("red"), "LM17-02は赤")
    assert(getCard(PURPLE).name === "十月幼騎ホロゥ・ウェイン・キッズ" && getCard(PURPLE).colors.includes("purple"), "LM17-04は紫")
    assert(getCard(GREEN).name === "五月幼王ロビン・キッズ" && getCard(GREEN).colors.includes("green"), "LM17-06は緑")
    assert(getCard(WHITE).name === "六月幼女神ユノー・キッズ" && getCard(WHITE).colors.includes("white"), "LM17-08は白")
    assert(getCard(YELLOW).name === "十一月幼姫 万霊カグラ・キッズ" && getCard(YELLOW).colors.includes("yellow"), "LM17-10は黄")
    assert(getCard(BLUE).name === "九月幼聖ムーン・ジェナーロ・キッズ" && getCard(BLUE).colors.includes("blue"), "LM17-12は青")
    assert(getCard(K_RED).name === "煌龍皇エグゼシードラゴン" && getCard(K_RED).colors.includes("red"), "BS40-CP04は赤の煌臨")
    assert(getCard(K_RED_SUMMON).name === "煌速龍マッハドラゴン" && getCard(K_RED_SUMMON).family.includes("十冠"), "BS40-008は赤・十冠の煌臨")
    assert(getCard(K_RED_PICK).name === "煌刃皇セブンソードタイガー" && getCard(K_RED_PICK).colors.includes("red"), "BS40-009は赤の煌臨")
    assert(getCard(OTHER_FREE).effects.some((e) => e.kind === "freeSummonFromHand" && e.event === "ownSpiritSummoned"), "P16-22は召喚反応の無償召喚持ち")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1赤バニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.battle && s.isFlashTiming; i++) {
        if (handleAction(s, s.priorityPlayer!, { type: "pass" }) !== null) break
    }
}

// p1 のフラッシュタイミングを開いて use() を実行し、ダミーのバトルを片付ける
function inOwnFlash(s: GameState, use: () => string | null): string | null {
    s.phase = "attack"
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1にフラッシュ優先権")
    const err = use()
    s.battle = null
    s.isFlashTiming = false
    s.priorityPlayer = "p1"
    const idx = s.players.p1.field.spirits.findIndex((x) => x.instanceId === dummy.instanceId)
    if (idx !== -1) s.players.p1.field.spirits.splice(idx, 1)
    refreshLevelAsOverrides(s)
    return err
}

console.log("=== 1. 前のターンに《煌臨》したスピリットに足すと『煌臨時』が出る＋コアはリザーブ＋不在バトル終了（Q18972・Q18973） ===")
{
    const s = game("case1-prev-turn")
    const base = put(s, "p1", K_RED_SUMMON, 2)
    s.players.p1.hand = [K_RED]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, "ターン3に《煌臨》する")
    assert(base.onKourinFiredTurn === 3, "ターン3に『煌臨時』発揮が記録される")
    assert(s.players.p1.hand.length === 1, "ターン3の『煌臨時』で1ドロー")

    // 次の自分ターン（ターン5）へ進める
    s.turn = 5
    s.timedEffects = []
    s.battle = null
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const bpBefore = effectiveBp(s, "p1", base)
    const handBefore = s.players.p1.hand.length
    const resBefore = s.players.p1.reserve
    const kids = put(s, "p1", RED, 3) // Lv2

    assert(handleAction(s, "p1", { type: "attack", instanceId: kids.instanceId }) === null, "LM17-02(Lv2)がアタック")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === kids.instanceId), "LM17-02は場から煌臨元へ移る")
    assert((base.kourinOrigins ?? []).includes(RED), "LM17-02が煌臨元カードとして追加される")
    assert(s.players.p1.reserve === resBefore + 3, "Q18972: 置かれていたコア3個は自分のリザーブへ")
    assert(s.players.p1.hand.length === handBefore + 1, "前のターン発揮なので『煌臨時』が発揮し1ドロー")
    assert(effectiveBp(s, "p1", base) === bpBefore + 10000, "『煌臨時』でBP+10000")
    assert(base.onKourinFiredTurn === 5, "ターン5の発揮が記録される")

    // Q18973: アタックしているスピリットがいないままバトル終了し、相手ライフは減らない
    const battleAfter = (s as GameState).battle
    assert(battleAfter !== null && battleAfter.attackerInstanceId === "", "Q18973: アタック中スピリットは不在のままバトル継続")
    closeFlash(s)
    if ((s as GameState).battle !== null) {
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ブロックせず解決")
    }
    assert(s.battle === null, "バトルが終了する")
    assert(s.players.p2.life === 5, "Q18973: アタッカー不在なので相手ライフは減らない")
}

console.log("=== 2. このターンに《煌臨》して発揮済みなら、足すだけ ===")
{
    const s = game("case2-same-turn-kourin")
    const base = put(s, "p1", K_RED_SUMMON, 2)
    s.players.p1.hand = [K_RED]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, "同じターンに《煌臨》")
    assert(base.onKourinFiredTurn === 3, "このターン発揮済み")

    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    const bpBefore = effectiveBp(s, "p1", base)
    const kids = put(s, "p1", RED, 3)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kids.instanceId }) === null, "LM17-02(Lv2)がアタック")
    assert((base.kourinOrigins ?? []).includes(RED), "煌臨元には追加される")
    assert(s.players.p1.hand.length === handBefore, "発揮済みなのでドローしない")
    assert(effectiveBp(s, "p1", base) === bpBefore, "発揮済みなのでBP+10000も起きない")
}

console.log("=== 3. fireEffect で発揮済みでも2回目には出ない ===")
{
    const s = game("case3-fire-effect-twice")
    const host = put(s, "p1", K_RED, 2)
    const kids1 = put(s, "p1", RED, 3)
    const kids2 = put(s, "p1", RED, 3)
    s.phase = "attack"

    // 1回目：未発揮なので fireEffect で『煌臨時』が出る
    assert(handleAction(s, "p1", { type: "attack", instanceId: kids1.instanceId }) === null, "1体目のLM17-02がアタック")
    assert(s.players.p1.hand.length === 1, "1回目は『煌臨時』が発揮して1ドロー")
    assert(host.onKourinFiredTurn === 3, "fireEffect 経由でも発揮ターンが記録される")
    closeFlash(s)
    if (s.battle !== null) {
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "バトル終了")
    }
    assert(s.battle === null, "1回目のバトル終了")

    // 2回目：同じターンに fireEffect で発揮済みなので足すだけ
    const handBefore = s.players.p1.hand.length
    const bpBefore = effectiveBp(s, "p1", host)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kids2.instanceId }) === null, "2体目のLM17-02がアタック")
    assert((host.kourinOrigins ?? []).length === 2, "2枚目も煌臨元には追加される")
    assert(s.players.p1.hand.length === handBefore, "2回目はドローしない")
    assert(effectiveBp(s, "p1", host) === bpBefore, "2回目はBP+10000しない")
}

console.log("=== 4. 『煌臨時』が止められていて発揮しなかったなら、その後足すと出る ===")
{
    const s = game("case4-suppressed-then-fire")
    const base = put(s, "p1", K_RED_SUMMON, 2)
    // このターン、p1 の『煌臨時』を止める
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "suppressTrigger", trigger: "onKourin" }],
    })
    s.players.p1.hand = [K_RED]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, "抑止中に《煌臨》")
    assert(s.players.p1.hand.length === 0, "『煌臨時』は止められて発揮しない")
    assert(base.onKourinFiredTurn === undefined, "止められて発揮しなかったときは記録しない")

    // 抑止を解除してから同じターンに LM17-02 で追加する
    s.timedEffects = []
    s.phase = "attack"
    const kids = put(s, "p1", RED, 3)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kids.instanceId }) === null, "抑止解除後にLM17-02がアタック")
    assert(s.players.p1.hand.length === 1, "未発揮なので『煌臨時』が発揮して1ドロー")
    assert(base.onKourinFiredTurn === 3, "ここで発揮ターンが記録される")
}

console.log("=== 5. 同じターンに重ね直した場合（前のカードで発揮済みなら出ない） ===")
{
    const s = game("case5-restack-same-turn")
    const base = put(s, "p1", K_RED_SUMMON, 2)
    s.players.p1.hand = [K_RED]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, "1枚目の《煌臨》（BS40-CP04）")
    assert(base.onKourinFiredTurn === 3, "前のカードで発揮済み")

    // ソウルコアをリザーブへ戻し、抑止中に2枚目（BS40-009）を重ね直す
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.trashCores -= 1
    s.players.p1.reserve += 1
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "suppressTrigger", trigger: "onKourin" }],
    })
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [K_RED_PICK]
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, "2枚目の《煌臨》（BS40-009）を重ね直す")
    assert(base.cardId === K_RED_PICK, "BS40-009に差し替わっている")
    assert(base.onKourinFiredTurn === 3, "重ね直しても同じ個体なので発揮ターンが残っている")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "2枚目の煌臨時は抑止されて不発")

    // 抑止を外してから LM17-02 で下に足しても、前のカードで同じターンに発揮済みなので出ない
    s.timedEffects = []
    s.phase = "attack"
    const kids = put(s, "p1", RED, 3)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kids.instanceId }) === null, "重ね直し後にLM17-02がアタック")
    assert((base.kourinOrigins ?? []).includes(RED), "煌臨元には追加される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "前のカードで発揮済みなのでBS40-009の『煌臨時』は出ない")
}

console.log("=== 6. 動かない場面（足さない／足す先がいない／色が違う／《煌臨》を持たない／Lv1） ===")
{
    // 6a. 対話で「足さない」を選ぶ
    const sNo = game("case6a-decline", true)
    const host = put(sNo, "p1", K_RED, 2)
    const kids = put(sNo, "p1", RED, 3)
    sNo.phase = "attack"
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: kids.instanceId }) === null, "対話アタック")
    assert(sNo.pendingChoice !== null && sNo.pendingChoice.confirm === true, "発動確認が出る")
    assert(handleAction(sNo, "p1", { type: "resolveChoice" }) === null, "発動しないを選ぶ")
    assert(sNo.players.p1.field.spirits.some((x) => x.instanceId === kids.instanceId), "場に残ったまま")
    assert((host.kourinOrigins ?? []).length === 0, "煌臨元には追加されない")

    // 6b. 足す先がいない
    const sNone = game("case6b-no-host")
    const kidsNone = put(sNone, "p1", RED, 3)
    sNone.phase = "attack"
    assert(handleAction(sNone, "p1", { type: "attack", instanceId: kidsNone.instanceId }) === null, "ホスト不在でアタック")
    assert(sNone.players.p1.field.spirits.some((x) => x.instanceId === kidsNone.instanceId), "ホスト不在なので場に残る")

    // 6c. 色が違う（紫の《煌臨》スピリットのみ）
    const sColor = game("case6c-wrong-color")
    const pHost = put(sColor, "p1", K_PURPLE, 2)
    const kidsColor = put(sColor, "p1", RED, 3)
    sColor.phase = "attack"
    assert(handleAction(sColor, "p1", { type: "attack", instanceId: kidsColor.instanceId }) === null, "色違いホストのみでアタック")
    assert(sColor.players.p1.field.spirits.some((x) => x.instanceId === kidsColor.instanceId), "色違いには追加できない")
    assert((pHost.kourinOrigins ?? []).length === 0, "紫ホストの煌臨元は空")

    // 6d. 《煌臨》を持たない（赤バニラのみ）
    const sNoK = game("case6d-no-kourin")
    const vHost = put(sNoK, "p1", VANILLA, 1)
    const kidsNoK = put(sNoK, "p1", RED, 3)
    sNoK.phase = "attack"
    assert(handleAction(sNoK, "p1", { type: "attack", instanceId: kidsNoK.instanceId }) === null, "非《煌臨》のみでアタック")
    assert(sNoK.players.p1.field.spirits.some((x) => x.instanceId === kidsNoK.instanceId), "非《煌臨》には追加できない")
    assert((vHost.kourinOrigins ?? []).length === 0, "バニラの煌臨元は空")

    // 6e. Lv1（コア1）ではLv2･Lv3効果は動かない
    const sLv1 = game("case6e-lv1")
    const hLv1 = put(sLv1, "p1", K_RED, 2)
    const kidsLv1 = put(sLv1, "p1", RED, 1)
    sLv1.phase = "attack"
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: kidsLv1.instanceId }) === null, "Lv1でアタック")
    assert(sLv1.players.p1.field.spirits.some((x) => x.instanceId === kidsLv1.instanceId), "Lv1なので追加効果は出ない")
    assert((hLv1.kourinOrigins ?? []).length === 0, "煌臨元は空")
}

console.log("=== 7. 手札からの召喚：召喚・《煌臨》・同名2枚で1枚だけ・違う名前なら両方・条件外 ===")
{
    // 7a. 召喚きっかけ：同名2枚で1枚だけ（LM17-02-e1）
    const sSum = game("case7a-summon-dup")
    sSum.phase = "main"
    sSum.players.p1.hand = [K_RED_SUMMON, RED, RED]
    assert(handleAction(sSum, "p1", { type: "summon", handIndex: 0 }) === null, "赤の《煌臨》スピリットを召喚")
    assert(sSum.players.p1.field.spirits.filter((x) => x.cardId === RED).length === 1, "同名2枚あっても1枚だけ召喚される")
    assert(sSum.players.p1.hand.filter((id) => id === RED).length === 1, "2枚目は手札に残る")

    // 7b. 違う名前なら両方（LM17-02 と P16-22 が十冠＋赤＋《煌臨》の BS40-008 召喚で両方出る）
    const sDiff = game("case7b-summon-diff-names")
    sDiff.phase = "main"
    sDiff.players.p1.hand = [K_RED_SUMMON, RED, OTHER_FREE]
    assert(handleAction(sDiff, "p1", { type: "summon", handIndex: 0 }) === null, "十冠＆赤《煌臨》を召喚")
    assert(sDiff.players.p1.field.spirits.some((x) => x.cardId === RED), "LM17-02が召喚される")
    assert(sDiff.players.p1.field.spirits.some((x) => x.cardId === OTHER_FREE), "別名のP16-22も同時に召喚される")

    // 7c. 《煌臨》きっかけ：同名2枚で1枚だけ（LM17-02-e2）
    const sK = game("case7c-kourin-dup")
    const base = put(sK, "p1", K_RED_SUMMON, 2)
    sK.players.p1.hand = [K_RED, RED, RED]
    assert(inOwnFlash(sK, () => handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, "赤のスピリットを《煌臨》")
    assert(sK.players.p1.field.spirits.filter((x) => x.cardId === RED).length === 1, "《煌臨》時も同名2枚で1枚だけ召喚される")
    assert(sK.players.p1.hand.filter((id) => id === RED).length === 1, "2枚目は手札に残る")

    // 7d. 条件外（紫《煌臨》や赤バニラの召喚では出ない）
    const sNg = game("case7d-summon-ng")
    sNg.phase = "main"
    sNg.players.p1.reserve = 15
    sNg.players.p1.hand = [K_PURPLE, VANILLA, RED]
    assert(handleAction(sNg, "p1", { type: "summon", handIndex: 0 }) === null, "紫の《煌臨》を召喚")
    assert(!sNg.players.p1.field.spirits.some((x) => x.cardId === RED), "色違いなので出ない")
    assert(handleAction(sNg, "p1", { type: "summon", handIndex: 0 }) === null, "赤バニラを召喚")
    assert(!sNg.players.p1.field.spirits.some((x) => x.cardId === RED), "《煌臨》を持たないので出ない")
}

console.log("=== 8. 対話での選択と、『煌臨時』の途中に選択がはさまった後の再開 ===")
{
    const s = game("case8-interactive-resume", true)
    const hostPick = put(s, "p1", K_RED_PICK, 2) // 煌臨時：BP7000以下1体破壊＋トラッシュコア回収
    const hostOther = put(s, "p1", K_RED, 2)
    const kids = put(s, "p1", RED, 3)
    const foe1 = put(s, "p2", VANILLA, 1)
    const foe2 = put(s, "p2", VANILLA, 1)
    s.players.p1.trashCores = 2
    s.phase = "attack"

    // 1. アタック → 発動確認
    assert(handleAction(s, "p1", { type: "attack", instanceId: kids.instanceId }) === null, "対話アタック")
    assert(s.pendingChoice !== null && s.pendingChoice.confirm === true, "発動確認待ちになる")
    // 2. 発動する → 追加先ホストの選択（2体いるので target 選択）
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動を承認")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "追加先のホスト選択待ちになる")
    assert(
        s.pendingChoice !== null && s.pendingChoice.candidates.includes(hostPick.instanceId) && s.pendingChoice.candidates.includes(hostOther.instanceId),
        "赤《煌臨》2体が候補に出る",
    )
    // 3. hostPick を選ぶ → 煌臨元に追加され、断る確認なしで『煌臨時』に入り、破壊対象選択で止まる
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: hostPick.instanceId }) === null, "BS40-009を追加先に選ぶ")
    assert((hostPick.kourinOrigins ?? []).includes(RED), "LM17-02がBS40-009の下に追加された")
    assert(hostPick.onKourinFiredTurn === 3, "『煌臨時』解決に入り発揮ターンが記録される")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "『煌臨時』の破壊対象選択で止まる（改めて断る確認は挟まない）")
    assert(
        s.pendingChoice !== null && s.pendingChoice.candidates.includes(foe1.instanceId) && s.pendingChoice.candidates.includes(foe2.instanceId),
        "相手スピリット2体が破壊候補に出る",
    )
    // 4. foe2 を選んで破壊 → 再開してトラッシュのコア2個回収へ
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: foe2.instanceId }) === null, "foe2を破壊対象に選ぶ")
    assert(s.pendingChoice !== null, "再開後のトラッシュコア回収で選択待ちになる")
    for (let i = 0; i < 6 && s.pendingChoice !== null; i++) {
        const firstOpt = s.pendingChoice.options?.[0]
        if (s.pendingChoice.kind === "target" && s.pendingChoice.candidates.length > 0) {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: hostPick.instanceId }) === null, "トラッシュのコアをhostPickに置く")
        } else if (s.pendingChoice.kind === "option" && firstOpt !== undefined) {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: firstOpt }) === null, "後続の選択肢に答える")
        } else {
            assert(handleAction(s, "p1", { type: "resolveChoice", allocation: { [hostPick.instanceId]: 2 } }) === null, "コア2個をhostPickに振り分ける")
        }
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe2.instanceId), "選んだfoe2が破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foe1.instanceId), "選ばなかったfoe1は残る")
    assert(s.players.p1.trashCores === 0 && hostPick.cores === 4, "再開後のトラッシュコア回収も完了した")
}

console.log("=== 9. 残り5色（LM17-04・06・08・10・12）の全エントリ（e1・e2・e3）発火確認 ===")
{
    const pairs: [string, string, string][] = [
        [PURPLE, K_PURPLE, "紫"],
        [GREEN, K_GREEN, "緑"],
        [WHITE, K_WHITE, "白"],
        [YELLOW, K_YELLOW, "黄"],
        [BLUE, K_BLUE, "青"],
    ]
    for (const [kidsId, kourinId, label] of pairs) {
        // e1: 召喚きっかけ
        const s1 = game(`case9-e1-${kidsId}`)
        s1.phase = "main"
        s1.players.p1.hand = [kourinId, kidsId]
        assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, `${label}(${kidsId})-e1: ${kourinId}を召喚`)
        assert(s1.players.p1.field.spirits.some((x) => x.cardId === kidsId), `${label}(${kidsId})-e1: 手札から無償召喚された`)

        // e2: 《煌臨》きっかけ
        const s2 = game(`case9-e2-${kidsId}`)
        const base = put(s2, "p1", kidsId, 2) // コスト5なのでそのまま煌臨元になる
        s2.players.p1.hand = [kourinId, kidsId]
        assert(inOwnFlash(s2, () => handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })) === null, `${label}(${kidsId})-e2: ${kourinId}を《煌臨》`)
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === kidsId), `${label}(${kidsId})-e2: 手札から無償召喚された`)

        // e3: アタック時追加＆『煌臨時』発揮
        const s3 = game(`case9-e3-${kidsId}`)
        const host = put(s3, "p1", kourinId, 2)
        const kids = put(s3, "p1", kidsId, 3)
        s3.phase = "attack"
        const bpBefore = effectiveBp(s3, "p1", host)
        assert(handleAction(s3, "p1", { type: "attack", instanceId: kids.instanceId }) === null, `${label}(${kidsId})-e3: アタック`)
        assert((host.kourinOrigins ?? []).includes(kidsId), `${label}(${kidsId})-e3: 煌臨元に追加された`)
        assert(effectiveBp(s3, "p1", host) === bpBefore + 10000, `${label}(${kidsId})-e3: 『煌臨時』が発揮してBP+10000`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1955）")
