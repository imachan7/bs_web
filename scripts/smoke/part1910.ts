// smoke パート1910（BS42 u02：今ある部品だけで書ける緑12枚。BS42_PLAN_green.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const C027 = "BS42-027" // 王獣一族タケノコドコド（緑・コスト3・剣獣）
const C028 = "BS42-028" // 百刀衆 風来のベニカミ（緑・コスト3・殻人）
const C029 = "BS42-029" // 山賊親分ヒゲコガ（緑・コスト4・殻人）
const C030 = "BS42-030" // ムスゾリラ（緑・コスト4・剣獣）
const C031 = "BS42-031" // 不思議王国 三月ラビット（緑・コスト4・四道）
const C032 = "BS42-032" // 剣翼鳥ディスティカ・イーグル（緑・コスト5・爪鳥・煌臨）
const C033 = "BS42-033" // 百刀衆 甲蛾のクルマックス（緑・コスト5・忍風/殻人）
const C082 = "BS42-082" // 翡翠に浮かぶ黒城（緑・コスト3・ネクサス）
const C083 = "BS42-083" // 緑の聖遺物（緑・コスト4・ネクサス）
const C090 = "BS42-090" // 風刃結界（緑・コスト3・マジック・バースト）
const C091 = "BS42-091" // ワイルドストーム（緑・コスト4・マジック）
const CRV6 = "BS42-RV006" // ブラックタウロス大王（緑・コスト8・殻虫/剣獣・煌臨）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DRAW_MAGIC = "BS01-117" // ダブルドロー（赤・コスト4・マジック）
const BRAVE_NORMAL = "BS10-065" // ヘッジボルグ（紫・コスト4・魔影・合体条件コスト4以上）
const BRAVE_SHINJU = "SD39-011" // 煌龍銃剣ガンズ・バルムンク（白・コスト6・神銃・合体条件コスト5以上）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C027).name === "王獣一族タケノコドコド" && getCard(C027).type === "spirit", "C027")
    assert(getCard(C028).name === "百刀衆 風来のベニカミ" && getCard(C028).type === "spirit", "C028")
    assert(getCard(C029).name === "山賊親分ヒゲコガ" && getCard(C029).type === "spirit", "C029")
    assert(getCard(C030).name === "ムスゾリラ" && getCard(C030).type === "spirit", "C030")
    assert(getCard(C031).name === "不思議王国 三月ラビット" && getCard(C031).type === "spirit", "C031")
    assert(getCard(C032).name === "剣翼鳥ディスティカ・イーグル" && getCard(C032).type === "spirit", "C032")
    assert(getCard(C033).name === "百刀衆 甲蛾のクルマックス" && getCard(C033).type === "spirit", "C033")
    assert(getCard(C082).name === "翡翠に浮かぶ黒城" && getCard(C082).type === "nexus", "C082")
    assert(getCard(C083).name === "緑の聖遺物" && getCard(C083).type === "nexus", "C083")
    assert(getCard(C090).name === "風刃結界" && getCard(C090).type === "magic", "C090")
    assert(getCard(C091).name === "ワイルドストーム" && getCard(C091).type === "magic", "C091")
    assert(getCard(CRV6).name === "ブラックタウロス大王" && getCard(CRV6).type === "spirit", "CRV6")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(DRAW_MAGIC).name === "ダブルドロー" && getCard(DRAW_MAGIC).type === "magic", "DRAW_MAGIC")
    assert(getCard(BRAVE_NORMAL).name === "ヘッジボルグ" && getCard(BRAVE_NORMAL).type === "brave", "BRAVE_NORMAL")
    assert(getCard(BRAVE_SHINJU).name === "煌龍銃剣ガンズ・バルムンク" && getCard(BRAVE_SHINJU).family.includes("神銃"), "BRAVE_SHINJU")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULT")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function passToAttackerFlash(s: GameState): void {
    if (s.isFlashTiming && s.priorityPlayer !== s.turnPlayer) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS42-027 王獣一族タケノコドコド ===")
{
    // e1: 召喚時に自身へボイドからコア1個
    const s = game("027-e1")
    s.players.p1.hand = [C027]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const inst = s.players.p1.field.spirits.find((x) => x.cardId === C027)
    assert(inst !== undefined && inst.cores === 2, `027-e1: 召喚時コア+1で2個（実際=${inst?.cores}）`)
}
{
    // e2: Lv2 相手のターン 相手の効果で手札が増えたとき枚数ぶんリザーブ+1
    const s = game("027-e2-ok")
    s.turnPlayer = "p2"
    s.phase = "main"
    putSpirit(s, "p1", C027, 3) // Lv2
    s.players.p2.hand = [DRAW_MAGIC]
    const before = s.players.p1.reserve
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.reserve === before + 2, `027-e2: 2枚ドローでリザーブ+2（${before}→${s.players.p1.reserve}）`)
}
{
    // e2 動かない: Lv1では発火しない
    const s = game("027-e2-lv1")
    s.turnPlayer = "p2"
    s.phase = "main"
    putSpirit(s, "p1", C027, 1) // Lv1
    s.players.p2.hand = [DRAW_MAGIC]
    const before = s.players.p1.reserve
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.reserve === before, `027-e2: Lv1では増えない（${before}→${s.players.p1.reserve}）`)
}
{
    // e2 動かない: 任意確認を断る
    const s = game("027-e2-decline", true)
    s.turnPlayer = "p2"
    s.phase = "main"
    putSpirit(s, "p1", C027, 3) // Lv2
    s.players.p2.hand = [DRAW_MAGIC]
    const before = s.players.p1.reserve
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.pendingChoice?.kind === "option", `027-e2: 任意確認が出る（実際=${s.pendingChoice?.kind}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: "no" })
    assert(s.players.p1.reserve === before, `027-e2: 断ると増えない（${before}→${s.players.p1.reserve}）`)
}

console.log("=== 2. BS42-028 百刀衆 風来のベニカミ ===")
{
    // e1: 召喚時 リザーブ+1 & 自身以外の殻人+1
    const s = game("028-e1-ok")
    const ally = putSpirit(s, "p1", C029, 1) // 殻人（緑シンボル1あり）
    s.players.p1.hand = [C028]
    const beforeRes = s.players.p1.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const self = s.players.p1.field.spirits.find((x) => x.cardId === C028)!
    // コスト3 - 軽減1 = 2 + 1コア配置 = -3, 効果でリザーブ +1 => -2
    assert(s.players.p1.reserve === beforeRes - 2, `028-e1: リザーブ+1（${beforeRes}→${s.players.p1.reserve}）`)
    assert(ally.cores === 2, `028-e1: 他の殻人に+1（実際=${ally.cores}）`)
    assert(self.cores === 1, `028-e1: 自身には置かれない（実際=${self.cores}）`)
}
{
    // e2: Lv2 アタック時 → バトル終了時に自身のコア3個をトラッシュへ置いて回復
    const s = game("028-e2-ok")
    const me = putSpirit(s, "p1", C028, 4) // Lv2
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(me.cores === 1, `028-e2: コア3個をトラッシュへ（残り=${me.cores}）`)
    assert(me.isRested === false, "028-e2: バトル終了時に回復")
    assert(s.players.p1.trashCores >= 3, `028-e2: トラッシュコア増加（${s.players.p1.trashCores}）`)
}
{
    // e2 動かない: Lv1では回復しない
    const s = game("028-e2-lv1")
    const me = putSpirit(s, "p1", C028, 1) // Lv1
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(me.isRested === true && me.cores === 1, "028-e2: Lv1は回復しない")
}

console.log("=== 3. BS42-029 山賊親分ヒゲコガ ===")
{
    // e1: アタック時 任意でコア+1 → そうしたとき相手スピリット1体疲労
    const s = game("029-e1-ok")
    const me = putSpirit(s, "p1", C029, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.cores === 2, `029-e1: 自身コア+1（実際=${me.cores}）`)
    assert(opp.isRested === true, "029-e1: 相手スピリット1体疲労")
}
{
    // e1 動かない: 任意を断るとコアも増えず相手も疲労しない
    const s = game("029-e1-decline", true)
    const me = putSpirit(s, "p1", C029, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.pendingChoice?.kind === "option", `029-e1: 任意確認が出る（実際=${s.pendingChoice?.kind}）`)
    handleAction(s, "p1", { type: "resolveChoice", option: "no" })
    assert(me.cores === 1 && opp.isRested === false, "029-e1: 断るとコア増えず相手も疲労しない")
}

console.log("=== 4. BS42-030 ムスゾリラ ===")
{
    // e1: 自分が《煌臨》で剣獣を重ねるとき、自分スピリットにコア+1 & 相手スピリット1体疲労
    const s = game("030-e1-ok")
    const musu = putSpirit(s, "p1", C030, 1)
    const host = putSpirit(s, "p1", C033, 2) // コスト5
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CRV6] // 剣獣・煌臨コスト5以上
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: musu.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(opp.isRested === true, "030-e1: 剣獣煌臨で相手スピリット1体疲労")
    assert(musu.cores + host.cores === 4, `030-e1: 自分スピリットにコア+1（合計=${musu.cores + host.cores}）`)
}
{
    // e1 動かない: 剣獣以外（爪鳥）の煌臨では発火しない
    const s = game("030-e1-ng")
    const musu = putSpirit(s, "p1", C030, 1)
    const host = putSpirit(s, "p1", C027, 2) // コスト3
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C032] // 爪鳥・煌臨コスト2以上
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: musu.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(opp.isRested === false && musu.cores + host.cores === 3, "030-e1: 剣獣以外の煌臨では発火しない")
}
{
    // e2: 合体時 Lv2 【旋風：1】相手アルティメットを重疲労
    const s = game("030-e2-ok")
    const me = putSpirit(s, "p1", C030, 3) // Lv2
    combineBrave(s, "p1", me, BRAVE_NORMAL)
    const oppUlt = putUltimate(s, "p2", ULT, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppUlt.isRested === true && oppUlt.heavyRested === true, "030-e2: 合体時Lv2【旋風：1】で重疲労")
}
{
    // e2 動かない: 非合体では発火しない
    const s = game("030-e2-ng")
    const me = putSpirit(s, "p1", C030, 3) // Lv2 非合体
    const oppUlt = putUltimate(s, "p2", ULT, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppUlt.isRested === false && !oppUlt.heavyRested, "030-e2: 非合体では重疲労しない")
}

console.log("=== 5. BS42-031 不思議王国 三月ラビット ===")
{
    // e1: アクセル モード0（疲労）→ 手元へ
    const s = game("031-e1-mode0", true)
    const me = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C031]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-031-e1" })
    assert(s.pendingChoice?.kind === "option", `031-e1: モード選択が出る（実際=${s.pendingChoice?.kind}）`)
    const opt0 = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[0] : undefined
    if (opt0 !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt0 })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    }
    assert(opp.isRested === true, "031-e1: モード0で相手スピリット疲労")
    assert(s.players.p1.tegamoto.includes(C031), "031-e1: 発揮後に手元へ")
}
{
    // e1: アクセル モード1（疲労状態の相手スピリットを手札へ戻す）→ 手元へ
    const s = game("031-e1-mode1", true)
    const me = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.players.p1.hand = [C031]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-031-e1" })
    const opt1 = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[1] : undefined
    if (opt1 !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt1 })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    }
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "031-e1: モード1で手札へ戻す")
    assert(s.players.p1.tegamoto.includes(C031), "031-e1: 発揮後に手元へ")
}
{
    // e2: 召喚時 四道の自分スピリット2体にコア1個ずつ
    const s = game("031-e2-ok")
    const ally = putSpirit(s, "p1", C031, 1)
    const other = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C031]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const summoned = s.players.p1.field.spirits.find((x) => x.instanceId !== ally.instanceId && x.cardId === C031)!
    assert(ally.cores === 2 && summoned.cores === 2, `031-e2: 四道2体にコア+1ずつ（ally=${ally.cores}, self=${summoned.cores}）`)
    assert(other.cores === 1, "031-e2: 四道以外には置かれない")
}

console.log("=== 6. BS42-032 剣翼鳥ディスティカ・イーグル ===")
{
    // e1 & e2: 疲労状態のコスト2以上へ手札から《煌臨》→ 煌臨時で回復
    const s = game("032-e1-e2")
    const host = putSpirit(s, "p1", C027, 1) // コスト3
    host.isRested = true
    const att = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C032]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: att.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(host.cardId === C032, "032-e1: コスト3へ煌臨できた")
    assert(!host.isRested, "032-e2: 煌臨時で回復")
}
{
    // e1 動かない: コスト1には煌臨できない
    const s = game("032-e1-ng")
    const host = putSpirit(s, "p1", VANILLA, 1) // コスト1
    const att = putSpirit(s, "p1", C027, 1)
    s.players.p1.hand = [C032]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: att.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(host.cardId === VANILLA && s.players.p1.hand.includes(C032), "032-e1: コスト1には煌臨できない")
}
{
    // e3: Lv2以上アタック中 相手はバーストを発動できない
    const s = game("032-e3-ok")
    const me = putSpirit(s, "p1", C032, 3) // Lv2
    putSpirit(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", C090)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.burst === C090, `032-e3: Lv2アタック中は相手バーストが発動できない（実際=${String(s.players.p2.burst)}）`)
}
{
    // e3 動かない: Lv1アタック中は相手バーストが発動する
    const s = game("032-e3-lv1")
    const me = putSpirit(s, "p1", C032, 1) // Lv1
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    placeBurst(s, "p2", C090)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.burst === null && !oppSp.isRested, "032-e3: Lv1では相手バーストが発動する")
}

console.log("=== 7. BS42-033 百刀衆 甲蛾のクルマックス ===")
{
    // e1: 召喚時 手札の神銃ブレイヴを無償召喚 → 自身にコア+1
    const s = game("033-e1-shinju")
    s.players.p1.hand = [C033, BRAVE_SHINJU]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const self = s.players.p1.field.spirits.find((x) => x.cardId === C033)!
    const hasBrave =
        s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_SHINJU) ||
        s.players.p1.field.combinedBraves.some((x) => x.cardId === BRAVE_SHINJU)
    assert(hasBrave, "033-e1: 神銃ブレイヴが無償召喚された")
    assert(self.cores === 2, `033-e1: 神銃ブレイヴ召喚で自身コア+1（実際=${self.cores}）`)
}
{
    // e1 動かない（非神銃）: 魔影ブレイヴ召喚では自身コアが増えない
    const s = game("033-e1-nonshinju")
    s.players.p1.hand = [C033, BRAVE_NORMAL]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const self = s.players.p1.field.spirits.find((x) => x.cardId === C033)!
    const hasBrave =
        s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_NORMAL) ||
        s.players.p1.field.combinedBraves.some((x) => x.cardId === BRAVE_NORMAL)
    assert(hasBrave, "033-e1: 魔影ブレイヴが無償召喚された")
    assert(self.cores === 1, `033-e1: 非神銃ブレイヴではコアは増えない（実際=${self.cores}）`)
}
{
    // e2: 合体時 Lv2以上 アタック時 BP比べで相手スピリットだけ破壊 → 回復
    const s = game("033-e2-ok")
    const me = putSpirit(s, "p1", C033, 3) // Lv2 BP8000+3000
    combineBrave(s, "p1", me, BRAVE_NORMAL)
    const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s)
    assert(me.isRested === false, "033-e2: BP勝ち破壊で回復")
}
{
    // e2 動かない: 相手がアルティメットでは回復しない
    const s = game("033-e2-ult")
    const me = putSpirit(s, "p1", C033, 3) // Lv2 BP8000+3000=11000
    combineBrave(s, "p1", me, BRAVE_NORMAL)
    const oppUlt = putUltimate(s, "p2", ULT, 1) // Lv3 BP6000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId })
    closeFlash(s)
    assert(me.isRested === true, "033-e2: 相手アルティメット破壊では回復しない")
}

console.log("=== 8. BS42-082 翡翠に浮かぶ黒城 ===")
{
    // e1: お互いのアタックステップ 殻人の自分スピリット回復時、相手スピリット1体疲労
    const s = game("082-e1-ok")
    putNexus(s, "p1", C082, 0) // Lv1
    const kakujin = putSpirit(s, "p1", C028, 1)
    kakujin.isRested = true
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    refreshSpirit(s, "p1", kakujin)
    assert(opp.isRested === true, "082-e1: 殻人回復で相手スピリット1体疲労")
}
{
    // e1 動かない: 殻人以外の回復では発火しない
    const s = game("082-e1-ng")
    putNexus(s, "p1", C082, 0)
    const kenju = putSpirit(s, "p1", C027, 1) // 剣獣
    kenju.isRested = true
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    refreshSpirit(s, "p1", kenju)
    assert(opp.isRested === false, "082-e1: 殻人以外の回復では疲労しない")
}
{
    // e2: Lv2 自分のアタックステップ 殻人アタック時 デッキ上1枚オープン → ブレイヴなら無償召喚
    const s = game("082-e2-brave")
    putNexus(s, "p1", C082, 1) // Lv2
    const kakujin = putSpirit(s, "p1", C028, 1)
    s.players.p1.deck[0] = BRAVE_NORMAL
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kakujin.instanceId })
    const summoned =
        s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_NORMAL) ||
        s.players.p1.field.combinedBraves.some((x) => x.cardId === BRAVE_NORMAL)
    assert(summoned, "082-e2: オープンしたブレイヴが無償召喚される")
}
{
    // e2: 非ブレイヴは破棄される
    const s = game("082-e2-nonbrave")
    putNexus(s, "p1", C082, 1) // Lv2
    const kakujin = putSpirit(s, "p1", C028, 1)
    s.players.p1.deck[0] = VANILLA
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kakujin.instanceId })
    assert(s.players.p1.trashCards.includes(VANILLA), "082-e2: 非ブレイヴは破棄される")
}
{
    // e2 動かない: Lv1では発火しない
    const s = game("082-e2-lv1")
    putNexus(s, "p1", C082, 0) // Lv1
    const kakujin = putSpirit(s, "p1", C028, 1)
    const deckBefore = s.players.p1.deck.length
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kakujin.instanceId })
    assert(s.players.p1.deck.length === deckBefore, "082-e2: Lv1ではオープンしない")
}

console.log("=== 9. BS42-083 緑の聖遺物 ===")
{
    // e1: お互いのアタックステップ お互いのスピリットのコアは0個にならない
    const s = game("083-e1-ok")
    putNexus(s, "p1", C083, 0) // Lv1
    const me = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    resolveAction(s, "p1", me, { type: "removeCores", from: ["spirit"], side: "opponent", to: "reserve", count: 1 })
    assert(opp.cores === 1, `083-e1: アタックステップ中はコアが0個にならない（実際=${opp.cores}）`)
    // メインステップなら0個になって消滅する
    s.phase = "main"
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", me, { type: "removeCores", from: ["spirit"], side: "opponent", to: "reserve", count: 1 })
    assert(s.players.p2.field.spirits.length === 0, "083-e1: メインステップ中は0個になり消滅する")
}
{
    // e2: Lv2 相手のターン 相手スピリットアタック時 相手は相手スピリット1体を疲労させる（相手が選ぶ）
    const s = game("083-e2-ok", true)
    s.turnPlayer = "p2"
    putNexus(s, "p1", C083, 2) // Lv2
    const oppAtt = putSpirit(s, "p2", VANILLA, 1)
    const oppOther = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtt.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p2", "083-e2: 相手が対象を選ぶ")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: oppOther.instanceId })
    assert(oppOther.isRested === true, "083-e2: 相手アタック時に相手のスピリット1体が疲労")
}
{
    // e2 動かない: Lv1では発火しない
    const s = game("083-e2-lv1")
    s.turnPlayer = "p2"
    putNexus(s, "p1", C083, 0) // Lv1
    const oppAtt = putSpirit(s, "p2", VANILLA, 1)
    const oppOther = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtt.instanceId })
    assert(oppOther.isRested === false, "083-e2: Lv1では疲労しない")
}

console.log("=== 10. BS42-090 風刃結界 ===")
{
    // e1: バースト（相手のアルティメットのアタック後）自分スピリット1体BP+10000＆回復
    const s = game("090-e1-ok")
    s.turnPlayer = "p2"
    const mySp = putSpirit(s, "p1", VANILLA, 1) // BP1000
    mySp.isRested = true
    placeBurst(s, "p1", C090)
    const oppUlt = putUltimate(s, "p2", ULT, 1)
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    assert(effectiveBp(s, "p1", mySp) === 11000, `090-e1: BP+10000（実際=${effectiveBp(s, "p1", mySp)}）`)
    assert(!mySp.isRested, "090-e1: BP+10000したスピリットが回復")
}
{
    // e2: フラッシュ モード1（コスト4以下3体疲労）
    const s = game("090-e2-mode1", true)
    const me = putSpirit(s, "p1", VANILLA, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 1) // コスト1
    const opp2 = putSpirit(s, "p2", VANILLA, 1) // コスト1
    const opp3 = putSpirit(s, "p2", VANILLA, 1) // コスト1
    const oppBig = putSpirit(s, "p2", C032, 1) // コスト5
    s.players.p1.hand = [C090]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice?.kind === "option", `090-e2: モード選択が出る（実際=${s.pendingChoice?.kind}）`)
    const opt1 = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[1] : undefined
    if (opt1 !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt1 })
    assert(opp1.isRested && opp2.isRested && opp3.isRested, "090-e2: コスト4以下3体が疲労")
    assert(!oppBig.isRested, "090-e2: コスト5は疲労しない")
}

console.log("=== 11. BS42-091 ワイルドストーム ===")
{
    // e1: 重疲労なし → 疲労状態の相手スピリット1体を手札に戻す
    const s = game("091-e1-hand")
    const me = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.players.p1.hand = [C091]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "091-e1: 重疲労なしは手札へ")
}
{
    // e1: 重疲労あり → 疲労状態の相手スピリット1体をデッキの下に戻す
    const s = game("091-e1-deck")
    const me = putSpirit(s, "p1", VANILLA, 1)
    const opp = putSpirit(s, "p2", C027, 1)
    opp.isRested = true
    opp.heavyRested = true
    s.players.p1.hand = [C091]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const deck = s.players.p2.deck
    assert(s.players.p2.field.spirits.length === 0 && deck[deck.length - 1] === C027, "091-e1: 重疲労ありはデッキ下へ")
}

console.log("=== 12. BS42-RV006 ブラックタウロス大王 ===")
{
    // e1: コスト5以上へ手札から《煌臨》できる／コスト4にはできない
    const s = game("rv006-e1")
    const hostOk = putSpirit(s, "p1", C033, 1) // コスト5
    const hostNg = putSpirit(s, "p1", C029, 1) // コスト4
    const att = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [CRV6]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: att.instanceId })
    passToAttackerFlash(s)
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostNg.instanceId })
    assert(hostNg.cardId === C029, "RV006-e1: コスト4には煌臨できない")
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOk.instanceId })
    assert(hostOk.cardId === CRV6, "RV006-e1: コスト5へ煌臨できた")
}
{
    // e2: Lv1以上 アタック時 BP比べで相手スピリットだけ破壊 → 相手ライフ1個をトラッシュへ
    const s = game("rv006-e2-ok")
    const me = putSpirit(s, "p1", CRV6, 1) // Lv1 BP8000
    const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s)
    assert(s.players.p2.life === lifeBefore - 1, `RV006-e2: 相手ライフ-1（${lifeBefore}→${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, `RV006-e2: トラッシュへ（${trashBefore}→${s.players.p2.trashCores}）`)
}
{
    // e3: 神銃ブレイヴ合体時 Lv2以上 相手ライフを減らしたら2コアをリザーブに置いて回復
    const s = game("rv006-e3-ok")
    const me = putSpirit(s, "p1", CRV6, 3) // Lv2
    combineBrave(s, "p1", me, BRAVE_SHINJU)
    const resBefore = s.players.p1.reserve
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(me.cores === 1, `RV006-e3: 2コアをリザーブへ（残り=${me.cores}）`)
    assert(s.players.p1.reserve === resBefore + 2, `RV006-e3: リザーブ+2（${resBefore}→${s.players.p1.reserve}）`)
    assert(me.isRested === false, "RV006-e3: 回復する")
}
{
    // e3 動かない: 非神銃ブレイヴ合体では回復しない
    const s = game("rv006-e3-nonshinju")
    const me = putSpirit(s, "p1", CRV6, 3) // Lv2
    combineBrave(s, "p1", me, BRAVE_NORMAL)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(me.cores === 3 && me.isRested === true, "RV006-e3: 非神銃ブレイヴでは回復しない")
}
{
    // e3 動かない: Lv1では発火しない
    const s = game("rv006-e3-lv1")
    const me = putSpirit(s, "p1", CRV6, 2) // Lv1 (Lv2は3コア)
    combineBrave(s, "p1", me, BRAVE_SHINJU)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(me.cores === 2 && me.isRested === true, "RV006-e3: Lv1では回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1910）")
