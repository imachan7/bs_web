// smoke パート1917（BS42 u09：煌臨編 段3 紫・緑・白・青8枚・BS42-021, 022, 034, 036, 045, RV005, 093, X06。#1990）
// 全エントリ発火＋条件つき節の不発場面。計画は docs/design/BS42_PLAN_*.md、部品は BS42_PARTS.md §9
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    endTurn,
    fireStepTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { millDeck } from "../../server/src/logic/zones/mill"
import { attachBrave } from "../../server/src/logic/brave"

const C021 = "BS42-021" // エグゾナイトドラゴン（紫・コスト5・死竜/無魔）
const C022 = "BS42-022" // 魔界参謀ドロスムーバ（紫・コスト6・呪鬼）
const C034 = "BS42-034" // 黒王獣コク・ガロウ（緑・コスト6・剣獣）
const C036 = "BS42-036" // 百刀衆 煌刃のミヤマ（緑・コスト7・殻人）
const C045 = "BS42-045" // ブリザスター・イーグル（白・コスト7・武装/機獣）
const RV005 = "BS42-RV005" // 女王アントレーヌ（緑・コスト5・怪虫/殻人）
const C093 = "BS42-093" // ドリームウェーブ（白・マジック・コスト4）
const X06 = "BS42-X06" // 海賊連合総長 フォージ・ロウ（青・コスト6・異合）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・効果なし）
const SHIRYU4 = "BS37-019" // ミストワイバーン（紫・コスト4・霊獣/死竜・効果なし）
const MUMA5 = "BS01-045" // 切り裂きヘディレス（紫・コスト5・無魔）
const MAJIN = "BS09-X36" // 魔界七将ベルドゴール（紫・コスト3・冥主/魔影）
const KENJU = "BS01-053" // リーヴォルフ（緑・コスト2・剣獣）
const SHINJU_BRAVE = "BS42-072" // 甲殻銃クワガシマ（緑・コスト4・神銃/殻人・ブレイヴ）
const KIJU = "BS02-041" // ライオライダー（白・コスト4・機獣）
const ANTMAN = "BS05-024" // 用心棒アントマン（緑・コスト4・殻人/怪虫・効果なし）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・殻人）
const KAIZOKU1 = "BS29-038" // 海賊砲手ハーヴィー（青・コスト4）
const KAIZOKU2 = "BS26-045" // 海賊将エドワード（青・コスト6）
const BLUE_KOURIN = "BS40-064" // 鯱鎧のハイラム（青・コスト6・《煌臨：コスト3以上》）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・コスト4・メイン2ドロー）
const NEXUS = "BS01-098" // 巨神の門（赤・ネクサス・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C021).name === "エグゾナイトドラゴン" && getCard(C021).family.includes("死竜"), "021")
    assert(getCard(C022).name === "魔界参謀ドロスムーバ" && getCard(C022).cost === 6, "022")
    assert(getCard(C034).name === "黒王獣コク・ガロウ" && getCard(C034).family.includes("剣獣"), "034")
    assert(getCard(C036).name === "百刀衆 煌刃のミヤマ" && getCard(C036).family.includes("殻人"), "036")
    assert(getCard(C045).name === "ブリザスター・イーグル" && getCard(C045).family.includes("機獣"), "045")
    assert(getCard(RV005).name === "女王アントレーヌ" && getCard(RV005).cost === 5, "RV005")
    assert(getCard(C093).name === "ドリームウェーブ" && getCard(C093).type === "magic", "093")
    assert(getCard(X06).name === "海賊連合総長 フォージ・ロウ" && getCard(X06).family.includes("異合"), "X06")
    assert(getCard(SHIRYU4).family.includes("死竜") && getCard(SHIRYU4).cost === 4 && getCard(SHIRYU4).effects.length === 0, "死竜コスト4")
    assert(getCard(MUMA5).family.includes("無魔") && getCard(MUMA5).cost === 5, "無魔コスト5")
    assert(getCard(MAJIN).name.includes("魔界七将"), "魔界七将")
    assert(getCard(KENJU).family.includes("剣獣"), "剣獣")
    assert(getCard(SHINJU_BRAVE).type === "brave" && getCard(SHINJU_BRAVE).family.includes("神銃"), "神銃ブレイヴ")
    assert(getCard(KIJU).family.includes("機獣") && getCard(KIJU).cost === 4, "機獣コスト4")
    assert(getCard(ANTMAN).name.includes("アントマン") && getCard(ANTMAN).family.includes("殻人"), "アントマン")
    assert(getCard(KAKUJIN).family.includes("殻人"), "殻人")
    assert(getCard(KAIZOKU1).name.includes("海賊") && getCard(KAIZOKU2).name.includes("海賊"), "海賊")
    assert(getCard(BLUE_KOURIN).colors.includes("blue") && getCard(BLUE_KOURIN).effects.some((e) => e.kind === "kourin"), "青の煌臨")
    assert(getCard(NEXUS).type === "nexus", "ネクサス")
    const counts: Record<string, number> = {
        [C021]: 4, [C022]: 2, [C034]: 2, [C036]: 3, [C045]: 4, [RV005]: 4, [C093]: 2, [X06]: 2,
    }
    for (const [id, n] of Object.entries(counts)) {
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
}

function coresForLv(cardId: string, lv: number): number {
    const found = getCard(cardId).levels.find((l) => l.level === lv)
    assert(found !== undefined, `${cardId} に Lv${lv} がある`)
    return found!.cores
}

function game(seed: string, phase: "main" | "attack" = "attack", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = phase
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].tegamoto = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins && origins.length > 0) inst.kourinOrigins = [...origins]
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function openOwnFlash(s: GameState): void {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1に優先権")
}

function answerOption(s: GameState, pid: PlayerId, includes: string): void {
    const opt = s.pendingChoice?.options?.find((o) => o.includes(includes))
    assert(opt !== undefined, `選択肢に「${includes}」がある（実際 ${JSON.stringify(s.pendingChoice?.options)}）`)
    assert(handleAction(s, pid, { type: "resolveChoice", option: opt! }) === null, `「${opt}」を選ぶ`)
}

console.log("=== 1. BS42-021（e1 煌臨：死竜/無魔 / e2 煌臨時 手元・トラッシュから召喚） ===")
{
    // 対話: 手元とトラッシュが同じ候補一覧に置き場名つきで出て、手元から召喚できる
    const s = game("021-tegamoto", "attack", true)
    const host = put(s, "p1", SHIRYU4, 1) // 死竜
    s.players.p1.hand = [C021]
    s.players.p1.tegamoto = [SHIRYU4]
    s.players.p1.trashCards = [SHIRYU4, MUMA5, VANILLA] // コスト5・違う系統は候補に出ない
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "021を死竜に煌臨")
    assert(host.cardId === C021, "重なった")
    // e2 は任意: まず発動確認
    assert(s.pendingChoice !== null, "021-e2: 発動確認が来る")
    answerOption(s, "p1", "発動する")
    const opts = s.pendingChoice?.options ?? []
    assert(opts.length === 2 && opts.some((o) => o.includes("手元")) && opts.some((o) => o.includes("トラッシュ")), `021-e2: 手元・トラッシュが同じ一覧（実際 ${JSON.stringify(opts)}）`)
    assert(!opts.some((o) => o.includes(getCard(MUMA5).name)), "021-e2: コスト5は選べない")
    answerOption(s, "p1", "手元")
    answerOption(s, "p1", "コア1個")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SHIRYU4 && sp !== host), "021-e2: 手元から召喚した")
    assert(s.players.p1.tegamoto.length === 0, "021-e2: 手元から出た")

    // 非対話: トラッシュだけに候補があればトラッシュから召喚
    const s2 = game("021-trash")
    const host2 = put(s2, "p1", SHIRYU4, 1)
    s2.players.p1.hand = [C021]
    s2.players.p1.trashCards = [SHIRYU4]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "021を煌臨2")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SHIRYU4 && sp !== host2), "021-e2: トラッシュから召喚した")
    assert(!s2.players.p1.trashCards.includes(SHIRYU4), "021-e2: トラッシュから出た")

    // 動かない: コスト5・違う系統しかなければ召喚しない
    const s3 = game("021-none")
    const host3 = put(s3, "p1", SHIRYU4, 1)
    s3.players.p1.hand = [C021]
    s3.players.p1.tegamoto = [MUMA5]
    s3.players.p1.trashCards = [VANILLA]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId }) === null, "021を煌臨3")
    assert(s3.players.p1.field.spirits.filter((sp) => sp.cardId === MUMA5 || sp.cardId === VANILLA).length === 1, "021-e2: 候補が無ければ召喚しない（ダミーのみ）")
}

console.log("=== 2. BS42-021（e3/e4 煌臨中Lv2 アタック/ブロック時 コアをリザーブへ） ===")
{
    const s = game("021-e3")
    const sp = put(s, "p1", C021, coresForLv(C021, 2), [SHIRYU4])
    const opp = put(s, "p2", VANILLA, 2)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "021アタック")
    assert(opp.cores === 1 && s.players.p2.reserve === reserveBefore + 1, "021-e3: 相手コア1個をリザーブへ")

    const s2 = game("021-e4")
    s2.turnPlayer = "p2"
    const blocker = put(s2, "p1", C021, coresForLv(C021, 2), [SHIRYU4])
    const attacker = put(s2, "p2", VANILLA, 2)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s2, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "021でブロック")
    assert(attacker.cores === 1, "021-e4: ブロック時も相手コア1個をリザーブへ")
}

console.log("=== 3. BS42-022（e1 煌臨：紫＆コスト3以上 / e2 煌臨元を破棄した枚数ぶん魔界七将を召喚） ===")
{
    // 対話: 煌臨元2枚を破棄して2枚まで召喚（いま破棄した魔界七将自身も召喚できる Q6712）
    const s = game("022-discard2", "attack", true)
    const host = put(s, "p1", MUMA5, 1, [MAJIN, VANILLA]) // 紫コスト5。煌臨元は重ねた後3枚
    s.players.p1.hand = [C022]
    s.players.p1.trashCards = [MAJIN]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "022を煌臨")
    assert(host.cardId === C022, "重なった")
    // 煌臨元を好きなだけ破棄: 2枚選んで止める
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "card" && (host.kourinOrigins?.length ?? 0) > 1) {
            // 魔界七将ベルドゴールを優先して破棄する
            const idx = pc.cardIndices?.find((i) => host.kourinOrigins?.[i] === MAJIN) ?? pc.cardIndices?.[0]
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx! }) === null, "煌臨元を1枚破棄")
        } else if (pc.options?.some((o) => o.includes("やめる") || o.includes("しない") || o.includes("終了"))) {
            answerOption(s, "p1", pc.options.find((o) => o.includes("やめる") || o.includes("しない") || o.includes("終了"))!)
        } else {
            break
        }
    }
    // 召喚の選択（トラッシュの魔界七将2枚ぶん）が来ていれば選ぶ
    guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "魔界七将を召喚")
        } else if (pc.options && pc.options.length > 0) {
            answerOption(s, "p1", pc.options[0]!)
        } else {
            assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "選択を閉じる")
        }
    }
    const summoned = s.players.p1.field.spirits.filter((sp) => sp.cardId === MAJIN)
    assert(summoned.length === 2, `022-e2: 破棄2枚ぶん魔界七将を2枚召喚（実際 ${summoned.length}）`)

    // 0枚破棄なら召喚なし（非対話は全部破棄してしまうので対話で即やめる）
    const s2 = game("022-discard0", "attack", true)
    const host2 = put(s2, "p1", MUMA5, 1)
    s2.players.p1.hand = [C022]
    s2.players.p1.trashCards = [MAJIN]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "022を煌臨2")
    guard = 0
    while (s2.pendingChoice && guard++ < 10) {
        const pc = s2.pendingChoice
        if (pc.optional) {
            assert(handleAction(s2, "p2" === "p2" ? "p1" : "p1", { type: "resolveChoice" }) === null, "破棄をやめる")
        } else {
            break
        }
    }
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === MAJIN), "022-e2: 0枚破棄なら召喚なし")
    assert(s2.players.p1.trashCards.includes(MAJIN), "022-e2: トラッシュの魔界七将は残る")
}

console.log("=== 4. BS42-034（e1 バースト【旋風：2】＋召喚 / e2 Lv2 剣獣アタック時 重疲労しなければブロックできない） ===")
{
    // バースト: 相手が自分の効果で手札を増やした後に発動
    const s = game("034-burst", "main")
    s.turnPlayer = "p2"
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", C034)
    s.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手がダブルドロー")
    assert(opp1.heavyRested === true && opp2.heavyRested === true, "034-e1: 【旋風：2】相手2体を重疲労")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C034), "034-e1: 発揮後にコストを支払わず召喚")

    // e2: 剣獣がアタック→相手は自分のスピリット1体を重疲労させてブロック（対話で選ぶ）
    const s2 = game("034-block", "attack", true)
    put(s2, "p1", C034, coresForLv(C034, 2))
    const attacker = put(s2, "p1", KENJU, 1)
    const blocker = put(s2, "p2", VANILLA, 1)
    const toll1 = put(s2, "p2", VANILLA, 1)
    const toll2 = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "剣獣アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(s2.pendingChoice?.kind === "target", "034-e2: 重疲労させるスピリットの選択待ち")
    assert(!(s2.pendingChoice?.candidates ?? []).includes(blocker.instanceId), "034-e2: ブロックするスピリット自身は候補から除く")
    assert(handleAction(s2, "p2", { type: "resolveChoice", instanceId: toll2.instanceId }) === null, "重疲労させるスピリットを選ぶ")
    assert(toll2.heavyRested === true && !toll1.heavyRested, "034-e2: 選んだスピリットが重疲労")
    assert(s2.battle?.blockerInstanceId === blocker.instanceId, "034-e2: 払ってブロック成立")

    // 重疲労できるスピリットがいなければブロックできない（ブロックするスピリット自身しかいない）
    const s3 = game("034-noblock")
    put(s3, "p1", C034, coresForLv(C034, 2))
    const attacker3 = put(s3, "p1", KENJU, 1)
    const blocker3 = put(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: attacker3.instanceId }) === null, "剣獣アタック2")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s3, "p2", { type: "block", instanceId: blocker3.instanceId }) !== null, "034-e2: 重疲労できるスピリットがいなければブロックできない")

    // すでに重疲労のスピリットしかいなければブロックできない。疲労状態（重疲労でない）は候補になる
    const s4 = game("034-heavyonly")
    put(s4, "p1", C034, coresForLv(C034, 2))
    const attacker4 = put(s4, "p1", KENJU, 1)
    const blocker4 = put(s4, "p2", VANILLA, 1)
    const heavy = put(s4, "p2", VANILLA, 1)
    heavy.isRested = true
    heavy.heavyRested = true
    assert(handleAction(s4, "p1", { type: "attack", instanceId: attacker4.instanceId }) === null, "剣獣アタック3")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s4, "p2", { type: "block", instanceId: blocker4.instanceId }) !== null, "034-e2: 重疲労状態のスピリットでは払えない")
    delete heavy.heavyRested // 疲労状態に戻すと候補になる
    assert(handleAction(s4, "p2", { type: "block", instanceId: blocker4.instanceId }) === null, "034-e2: 疲労状態のスピリットを重疲労させてブロックできる")
    assert(heavy.heavyRested === true, "034-e2: 疲労状態から重疲労になった")

    // 剣獣以外のアタックでは要らない
    const s5 = game("034-nonkenju")
    put(s5, "p1", C034, coresForLv(C034, 2))
    const attacker5 = put(s5, "p1", VANILLA, 1)
    const blocker5 = put(s5, "p2", VANILLA, 1)
    assert(handleAction(s5, "p1", { type: "attack", instanceId: attacker5.instanceId }) === null, "剣獣以外アタック")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s5, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s5, "p2", { type: "block", instanceId: blocker5.instanceId }) === null, "034-e2: 剣獣以外のアタックでは重疲労なしでブロックできる")
}

console.log("=== 5. BS42-036（e1 煌臨：緑＆コスト4以上 / e2 煌臨時3体疲労＋神銃ブレイヴなら殻人3体回復） ===")
{
    // スピリット状態の神銃ブレイヴに重ねる（【装填】で合体しない）
    const s = game("036-brave-nocombine", "attack", true)
    const brave = put(s, "p1", SHINJU_BRAVE, 1)
    const allies = [put(s, "p1", KAKUJIN, 1), put(s, "p1", KAKUJIN, 1), put(s, "p1", KAKUJIN, 1)]
    for (const a of allies) a.isRested = true
    const opps = [put(s, "p2", VANILLA, 1), put(s, "p2", VANILLA, 1), put(s, "p2", VANILLA, 1)]
    s.players.p1.hand = [C036]
    openOwnFlash(s)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brave.instanceId }) === null, "036を神銃ブレイヴに煌臨")
    // 合体するか聞かれたら合体しない
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.options?.some((o) => o.includes("合体しない"))) {
            answerOption(s, "p1", "合体しない")
        } else if (pc.kind === "target" && pc.candidates) {
            const wanted = pc.prompt.includes("回復") ? allies : opps
            const pick = pc.candidates.find((id) => wanted.some((w) => w.instanceId === id)) ?? pc.candidates[0]!
            assert(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pick }) === null, "対象を選ぶ")
        } else if (pc.options && pc.options.length > 0) {
            answerOption(s, pc.pid, pc.options[0]!)
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, "選択を閉じる")
        }
    }
    assert(brave.cardId === C036, "重なった")
    assert(opps.every((o) => o.isRested), "036-e2: 相手スピリット3体を疲労")
    assert(allies.every((a) => !a.isRested), "036-e2: 神銃ブレイヴに煌臨していたので殻人3体を回復")

    // 【装填】で合体しても回復する
    const s2 = game("036-brave-combine", "attack", true)
    const brave2 = put(s2, "p1", SHINJU_BRAVE, 1)
    const allies2 = [put(s2, "p1", KAKUJIN, 1), put(s2, "p1", KAKUJIN, 1), put(s2, "p1", KAKUJIN, 1)]
    for (const a of allies2) a.isRested = true
    const opps2 = [put(s2, "p2", VANILLA, 1), put(s2, "p2", VANILLA, 1), put(s2, "p2", VANILLA, 1)]
    s2.players.p1.hand = [C036]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brave2.instanceId }) === null, "036を神銃ブレイヴに煌臨2")
    guard = 0
    while (s2.pendingChoice && guard++ < 10) {
        const pc = s2.pendingChoice
        if (pc.options?.some((o) => o.includes("合体する"))) {
            answerOption(s2, "p1", "合体する")
        } else if (pc.kind === "target" && pc.candidates) {
            const wanted = pc.prompt.includes("回復") ? allies2 : opps2
            const pick = pc.candidates.find((id) => wanted.some((w) => w.instanceId === id)) ?? pc.candidates[0]!
            assert(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pick }) === null, "対象を選ぶ2")
        } else if (pc.options && pc.options.length > 0) {
            answerOption(s2, pc.pid, pc.options[0]!)
        } else {
            assert(handleAction(s2, pc.pid, { type: "resolveChoice" }) === null, "選択を閉じる2")
        }
    }
    assert(opps2.every((o) => o.isRested), "036-e2: 合体しても相手3体を疲労")
    assert(allies2.every((a) => !a.isRested), "036-e2: 【装填】で合体して抜けた後も殻人3体を回復")

    // ふつうのスピリットに重ねると回復しない
    const s3 = game("036-spirit")
    const host3 = put(s3, "p1", KAKUJIN, 1)
    const allies3 = [put(s3, "p1", KAKUJIN, 1), put(s3, "p1", KAKUJIN, 1), put(s3, "p1", KAKUJIN, 1)]
    for (const a of allies3) a.isRested = true
    const opps3 = [put(s3, "p2", VANILLA, 1), put(s3, "p2", VANILLA, 1), put(s3, "p2", VANILLA, 1)]
    s3.players.p1.hand = [C036]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId }) === null, "036をふつうのスピリットに煌臨")
    assert(opps3.every((o) => o.isRested), "036-e2: 相手3体を疲労")
    assert(allies3.every((a) => a.isRested), "036-e2: 神銃ブレイヴでなければ回復しない")
}

console.log("=== 6. BS42-036（e3 合体時Lv2 アタック時 疲労した相手を戻して回復） ===")
{
    const s = game("036-e3")
    const sp = put(s, "p1", C036, coresForLv(C036, 2))
    const brave = createInstance(SHINJU_BRAVE, s.turn, 1)
    attachBrave(s, "p1", sp, brave)
    const opp = put(s, "p2", VANILLA, 1)
    opp.isRested = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "036アタック")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "036-e3: 疲労状態の相手を手札に戻すことで")
    assert(!sp.isRested, "036-e3: このスピリットは回復する")
}

console.log("=== 7. BS42-045（e1 煌臨：コスト4以上 相手アタックステップ / e2 機獣なら相手すべて手札） ===")
{
    const s = game("045-kiju")
    s.turnPlayer = "p2"
    const host = put(s, "p1", KIJU, 1)
    const opps = [put(s, "p2", VANILLA, 1), put(s, "p2", VANILLA, 1), put(s, "p2", VANILLA, 1)]
    s.players.p1.hand = [C045]
    assert(handleAction(s, "p2", { type: "attack", instanceId: opps[0]!.instanceId }) === null, "相手アタック")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "045を機獣に煌臨")
    assert(host.cardId === C045, "重なった")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.filter((c) => c === VANILLA).length === 3, "045-e2: 機獣に煌臨していたので相手すべて手札")

    const s2 = game("045-other")
    s2.turnPlayer = "p2"
    const host2 = put(s2, "p1", KAKUJIN, 1) // コスト5・機獣でない
    const opps2 = [put(s2, "p2", VANILLA, 1), put(s2, "p2", VANILLA, 1), put(s2, "p2", VANILLA, 1)]
    s2.players.p1.hand = [C045]
    assert(handleAction(s2, "p2", { type: "attack", instanceId: opps2[0]!.instanceId }) === null, "相手アタック2")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "045を機獣以外に煌臨")
    assert(s2.players.p2.field.spirits.length === 2 && s2.players.p2.hand.filter((c) => c === VANILLA).length === 1, "045-e2: 機獣でなければ相手1体だけ手札")
}

console.log("=== 8. BS42-045（e3/e4 煌臨中Lv2 アタック/ブロック時 ターンに1回回復） ===")
{
    const s = game("045-e3")
    const sp = put(s, "p1", C045, coresForLv(C045, 2), [KIJU])
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "045アタック")
    assert(!sp.isRested, "045-e3: アタック時に回復")
    // バトルを終えてもう一度アタックしてもターンに1回なので回復しない
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "045再アタック")
    assert(sp.isRested, "045-e3: ターンに1回なので2回目は回復しない")

    const s2 = game("045-e4")
    s2.turnPlayer = "p2"
    const blocker = put(s2, "p1", C045, coresForLv(C045, 2), [KIJU])
    const attacker = put(s2, "p2", VANILLA, 1)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s2, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "045でブロック")
    assert(!blocker.isRested, "045-e4: ブロック時に回復")
}

console.log("=== 9. BS42-RV005（e1 煌臨：殻人 / e2 召喚時 / e3 煌臨時 アントマンなら2体疲労 / e4 Lv2 殻人BP+5000） ===")
{
    // 召喚: コア2個置くが疲労はなし
    const s = game("rv005-summon", "main")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [RV005]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV005を召喚")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === RV005)
    assert(summoned !== undefined && summoned.cores === coresForLv(RV005, 1) + 2, "RV005-e2: ボイドからコア2個を置く")
    assert(!opp.isRested, "RV005-e2: 召喚では疲労なし")

    // アントマンに煌臨: コア2個＋相手2体疲労
    const s2 = game("rv005-antman")
    const host = put(s2, "p1", ANTMAN, 1)
    const opps = [put(s2, "p2", VANILLA, 1), put(s2, "p2", VANILLA, 1)]
    s2.players.p1.hand = [RV005]
    openOwnFlash(s2)
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "RV005をアントマンに煌臨")
    assert(host.cardId === RV005 && host.cores === 1 + 2, "RV005-e3: ボイドからコア2個を置く")
    assert(opps.every((o) => o.isRested), "RV005-e3: アントマンに煌臨したので相手2体を疲労")

    // アントマン以外に煌臨: 疲労なし
    const s3 = game("rv005-other")
    const host3 = put(s3, "p1", KAKUJIN, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [RV005]
    openOwnFlash(s3)
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId }) === null, "RV005をアントマン以外に煌臨")
    assert(!opp3.isRested, "RV005-e3: アントマンでなければ疲労なし")

    // e4: Lv2で殻人すべてBP+5000
    const s4 = game("rv005-e4", "main")
    const queen = put(s4, "p1", RV005, coresForLv(RV005, 2))
    const ally = put(s4, "p1", ANTMAN, 1)
    const baseBp = getCard(ANTMAN).levels[0]!.bp
    assert(effectiveBp(s4, "p1", ally) === baseBp + 5000, "RV005-e4: 殻人をBP+5000")
    assert(effectiveBp(s4, "p1", queen) === getCard(RV005).levels[1]!.bp + 5000, "RV005-e4: 自身も殻人なのでBP+5000")
}

console.log("=== 10. BS42-093（e1 デッキから破棄されたとき / e2 フラッシュ） ===")
{
    // 対話: 発動して相手1体を手札に戻し、自分も手札へ
    const s = game("093-mill", "main", true)
    const opp = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [C093, ...Array.from({ length: 39 }, () => VANILLA)]
    millDeck(s, "p1", 1, "p2")
    assert(s.pendingChoice !== null, "093-e1: 発動するか聞かれる")
    answerOption(s, "p1", "発動する")
    assert(s.pendingChoice?.kind === "target", "093-e1: 戻す相手スピリットの選択待ち")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "戻す相手を選ぶ")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "093-e1: 相手スピリット1体を手札に戻す")
    assert(s.players.p1.hand.includes(C093) && !s.players.p1.trashCards.includes(C093), "093-e1: このマジックカードを手札に加える")

    // 断る: どちらも起きない
    const s2 = game("093-decline", "main", true)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.deck = [C093, ...Array.from({ length: 39 }, () => VANILLA)]
    millDeck(s2, "p1", 1, "p2")
    assert(s2.pendingChoice !== null, "093-e1: 発動確認2")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "発動しない")
    assert(s2.players.p2.field.spirits.includes(opp2), "093-e1: 断れば相手は戻らない")
    assert(s2.players.p1.trashCards.includes(C093) && !s2.players.p1.hand.includes(C093), "093-e1: 断れば自分も手札に来ない")

    // 相手スピリットがいなくても自分は手札へ
    const s3 = game("093-noopp", "main", true)
    s3.players.p1.deck = [C093, ...Array.from({ length: 39 }, () => VANILLA)]
    millDeck(s3, "p1", 1, "p2")
    assert(s3.pendingChoice !== null, "093-e1: 発動確認3")
    answerOption(s3, "p1", "発動する")
    assert(s3.players.p1.hand.includes(C093), "093-e1: 相手スピリットがいなくても手札に加える")

    // e2 フラッシュ: 相手1体を手札に戻す
    const s4 = game("093-flash")
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.players.p1.hand = [C093]
    openOwnFlash(s4)
    assert(handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "093フラッシュ使用")
    assert(!s4.players.p2.field.spirits.includes(opp4) && s4.players.p2.hand.includes(VANILLA), "093-e2: 相手スピリット1体を手札に戻す")
}

console.log("=== 11. BS42-X06（e1 アタックステップ開始時 ソウルコアをトラッシュに置いて海賊に煌臨を貸す） ===")
{
    const s = game("x06-e1")
    put(s, "p1", X06, coresForLv(X06, 1))
    const pirate1 = put(s, "p1", KAIZOKU1, 1)
    const pirate2 = put(s, "p1", KAIZOKU2, 1)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [BLUE_KOURIN, BLUE_KOURIN]
    fireStepTriggers(s, "attack")
    assert(s.players.p1.soulCore?.zone === "trash", "X06-e1: 自分の[ソウルコア]をトラッシュに置く")

    // 海賊以外のアタックでは出ない
    assert(handleAction(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "海賊以外アタック")
    assert(s.players.p1.hand.length === 2 && other.cardId === VANILLA, "X06-e1: 海賊以外では煌臨しない")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")

    // 海賊のアタックで青を重ねる（[ソウルコア]がトラッシュにあっても可）
    assert(handleAction(s, "p1", { type: "attack", instanceId: pirate1.instanceId }) === null, "海賊1アタック")
    assert(pirate1.cardId === BLUE_KOURIN, "X06-e1: 手札の青をそのスピリットに《煌臨》で重ねる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける2")

    // 同ターン2回目もできる
    assert(handleAction(s, "p1", { type: "attack", instanceId: pirate2.instanceId }) === null, "海賊2アタック")
    assert(pirate2.cardId === BLUE_KOURIN, "X06-e1: 同ターン2回目も重ねられる")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける3")

    // 次ターンには残らない: ターンを進めて海賊がアタックしても重ならない
    s.players.p1.hand = [BLUE_KOURIN]
    const pirate3 = put(s, "p1", KAIZOKU1, 1)
    endTurn(s)
    endTurn(s)
    assert(s.turnPlayer === "p1", "自分のターンに戻った")
    s.phase = "attack"
    pirate3.isRested = false
    assert(handleAction(s, "p1", { type: "attack", instanceId: pirate3.instanceId }) === null, "次ターン海賊アタック")
    assert(pirate3.cardId === KAIZOKU1 && s.players.p1.hand.includes(BLUE_KOURIN), "X06-e1: 次ターンには残らない")
}

console.log("=== 12. BS42-X06（e2 Lv2アタック時 ブレイヴ/ネクサスを出してマジック破棄しなければブロックできない） ===")
{
    const s = game("x06-e2")
    const sp = put(s, "p1", X06, coresForLv(X06, 2))
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [NEXUS]
    s.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "X06アタック")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === NEXUS), "X06-e2: 手札のネクサスをコストを支払わず配置")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    assert(!s.players.p2.hand.includes(DOUBLE_DRAW) && s.players.p2.trashCards.includes(DOUBLE_DRAW), "X06-e2: マジック1枚を破棄してブロック")

    // マジックが無ければブロックできない
    const s2 = game("x06-e2-nomagic")
    const sp2 = put(s2, "p1", X06, coresForLv(X06, 2))
    const blocker2 = put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [NEXUS]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "X06アタック2")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(s2, "p2", { type: "block", instanceId: blocker2.instanceId }) !== null, "X06-e2: 破棄するマジックが無ければブロックできない")
}

console.log("すべてのチェックに合格しました 🎉（part1917）")
