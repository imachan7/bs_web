// smoke パート1607（異魔神3枚：BS39-050 時魔神・BSC25-031 一角魔神・BSC25-032 双頭魔神。docs/design/IMAJIN_REMAINING.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TOKI = "BS39-050" // 時魔神（紫・異魔神ブレイヴ・コスト4・左右コスト4以上）
const IKKAKU = "BSC25-031" // 一角魔神（赤・異魔神ブレイヴ・コスト5・左右コスト4以上）
const SOTO = "BSC25-032" // 双頭魔神（赤・異魔神ブレイヴ・コスト5・左右コスト5以上）
const SHINOU = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・神皇・コスト7・最大Lv2：1/3）
const RYUJIN = "BS01-021" // 焔竜魔人マ・グー（赤・竜人・コスト6・最大Lv3：1/3/7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・地竜・コスト1・最大Lv3：1/2/3・BP1000/3000/4000）
const RED_FLASH = "BS01-122" // フレイムテンペスト（赤・コスト6・フラッシュ）
const RED_MAIN_FLASH = "BS01-117" // ダブルドロー（赤・コスト4・メイン/フラッシュ）
const WHITE_FLASH = "BS01-144" // サイレントウォール（白・コスト4・フラッシュ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TOKI).name === "時魔神" && getCard(TOKI).type === "brave", "TOKIは時魔神")
    assert(getCard(IKKAKU).name === "一角魔神" && getCard(IKKAKU).type === "brave", "IKKAKUは一角魔神")
    assert(getCard(SOTO).name === "双頭魔神" && getCard(SOTO).type === "brave", "SOTOは双頭魔神")
    assert(getCard(SHINOU).name === "酉の十二神皇ゲイル・フェニックス" && getCard(SHINOU).family.includes("神皇"), "SHINOUは神皇スピリット")
    assert(getCard(RYUJIN).name === "焔竜魔人マ・グー" && getCard(RYUJIN).family.includes("竜人") && getCard(RYUJIN).cost === 6, "RYUJINはコスト6竜人")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
    assert(getCard(RED_FLASH).name === "フレイムテンペスト" && getCard(RED_FLASH).colors.includes("red"), "RED_FLASHは赤マジック")
    assert(getCard(RED_MAIN_FLASH).name === "ダブルドロー" && getCard(RED_MAIN_FLASH).colors.includes("red"), "RED_MAIN_FLASHは赤マジック")
    assert(getCard(WHITE_FLASH).name === "サイレントウォール" && getCard(WHITE_FLASH).colors.includes("white"), "WHITE_FLASHは白マジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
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

function combineImajin(
    s: GameState,
    pid: PlayerId,
    braveCardId: string,
    slots: { left?: ReturnType<typeof createInstance>; right?: ReturnType<typeof createInstance> },
): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    if (slots.left) {
        ;(slots.left.braveRefs ??= []).push({ instanceId: brave.instanceId, slot: "left" })
    }
    if (slots.right) {
        ;(slots.right.braveRefs ??= []).push({ instanceId: brave.instanceId, slot: "right" })
    }
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. BS39-050 時魔神：trashReturnOnNameSummoned.optional（Q20609） ===")
{
    // 1a. 動く場面（対話あり）：トラッシュに2枚あるとき「神皇」召喚で1枚ずつ確認し、1枚目戻す・2枚目断る
    const s = game("toki-ok", true)
    s.phase = "main"
    s.players.p1.hand = [SHINOU]
    s.players.p1.trashCards = [TOKI, TOKI]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.optional === true, "1枚目の時魔神で任意の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "戻す" })
    assert(s.players.p1.hand.filter((id) => id === TOKI).length === 1, "1枚目が手札に戻った")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.optional === true, "2枚目の時魔神でも続けて任意の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.pendingChoice === null, "2枚目を断って解決が終わる")
    assert(s.players.p1.hand.filter((id) => id === TOKI).length === 1, "手札に戻ったのは1枚だけ")
    assert(s.players.p1.trashCards.filter((id) => id === TOKI).length === 1, "断った2枚目はトラッシュに残る")

    // 1b. 動かない場面：「神皇」を持たないスピリットを召喚しても確認は出ず戻らない
    const s2 = game("toki-ng", true)
    s2.phase = "main"
    s2.players.p1.hand = [VANILLA]
    s2.players.p1.trashCards = [TOKI]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.pendingChoice === null, "神皇以外の召喚では確認が出ない")
    assert(s2.players.p1.trashCards.filter((id) => id === TOKI).length === 1, "時魔神はトラッシュに残る")
}

console.log("=== 2. BSC25-031 一角魔神：magicFreeGrant.condition=selfIsAttacking（Q11963） ===")
{
    // 2a. 動く場面：右合体スピリットがアタック中のフラッシュで手札の赤マジック1枚が無償、2枚目は通常コスト、メイン効果は不可
    const s = game("ikkaku-ok", false)
    const leftHost = putSpirit(s, "p1", RYUJIN, 1)
    const rightHost = putSpirit(s, "p1", RYUJIN, 1)
    combineImajin(s, "p1", IKKAKU, { left: leftHost, right: rightHost })
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.players.p1.hand = [RED_FLASH, RED_MAIN_FLASH, WHITE_FLASH]
    s.players.p1.reserve = 0

    // アタック宣言 → フラッシュタイミング（相手パス → 自分へ）
    handleAction(s, "p1", { type: "attack", instanceId: rightHost.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(s.isFlashTiming && s.battle?.attackerInstanceId === rightHost.instanceId, "右合体アタック中のフラッシュタイミング")
    assert(effectiveCost(s, "p1", getCard(RED_FLASH), false, [], false, true) === 0, "右合体アタック中は赤マジックが無償")
    assert(effectiveCost(s, "p1", getCard(WHITE_FLASH), false, [], false, true) > 0, "白マジックは無償にならない")

    // Q11963：フラッシュタイミングにメイン効果は使用できない
    const errMain = handleAction(s, "p1", { type: "castMagic", handIndex: 1, timing: "main" })
    assert(errMain !== null, "フラッシュタイミングではメイン効果を使えない（Q11963）")

    // 1枚目の赤マジックを無償使用
    const errCast = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(errCast === null, "1枚目の赤マジックをリザーブ0で無償使用できる")
    assert(effectiveCost(s, "p1", getCard(RED_MAIN_FLASH), false, [], false, true) > 0, "oncePerBattle により2枚目の赤マジックは無償にならない")

    // 2b. 動かない場面①：左合体スピリットがアタック中（右合体ホストではない）→ 無償にならない
    const sLeft = game("ikkaku-left", false)
    const lh = putSpirit(sLeft, "p1", RYUJIN, 1)
    const rh = putSpirit(sLeft, "p1", RYUJIN, 1)
    combineImajin(sLeft, "p1", IKKAKU, { left: lh, right: rh })
    sLeft.phase = "attack"
    sLeft.players.p1.hand = [RED_FLASH]
    handleAction(sLeft, "p1", { type: "attack", instanceId: lh.instanceId })
    handleAction(sLeft, "p2", { type: "pass" })
    assert(effectiveCost(sLeft, "p1", getCard(RED_FLASH), false, [], false, true) > 0, "左合体スピリットのアタック中は無償にならない")

    // 2c. 動かない場面②：右合体スピリットがブロック中（アタック中ではない）→ 無償にならない
    const sBlock = game("ikkaku-block", false)
    const blkHost = putSpirit(sBlock, "p1", RYUJIN, 1)
    combineImajin(sBlock, "p1", IKKAKU, { right: blkHost })
    const oppAtk = putSpirit(sBlock, "p2", RYUJIN, 1)
    sBlock.turnPlayer = "p2"
    sBlock.phase = "attack"
    sBlock.players.p1.hand = [RED_FLASH]
    handleAction(sBlock, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(sBlock, "p1", { type: "pass" })
    handleAction(sBlock, "p2", { type: "pass" })
    handleAction(sBlock, "p1", { type: "block", instanceId: blkHost.instanceId })
    assert(sBlock.battle?.blockerInstanceId === blkHost.instanceId, "右合体スピリットがブロック中")
    assert(effectiveCost(sBlock, "p1", getCard(RED_FLASH), false, [], false, true) > 0, "ブロック中は selfIsAttacking を満たさず無償にならない")
}

console.log("=== 3. BSC25-032 双頭魔神：TargetFilter.isMaxLevel（Q20944） ===")
{
    // 3a. 動く場面：最大Lv2でLv2の1体＋最大Lv3でLv3の1体＝計2体が最高Lv（最大Lv3でLv2の1体は除外）→ 相手BP6000以下を2体破壊
    const s = game("soto-ok", false)
    const maxLv2 = putSpirit(s, "p1", SHINOU, 3) // 最大Lv2・Lv2（最高Lv）
    const maxLv3 = putSpirit(s, "p1", RYUJIN, 7) // 最大Lv3・Lv3（最高Lv・右合体ホスト）
    putSpirit(s, "p1", VANILLA, 2) // 最大Lv3・Lv2（最高Lvではない）
    combineImajin(s, "p1", SOTO, { right: maxLv3 })
    putSpirit(s, "p2", VANILLA, 1) // BP1000
    putSpirit(s, "p2", VANILLA, 2) // BP3000
    putSpirit(s, "p2", VANILLA, 3) // BP4000
    s.phase = "attack"
    assert(maxLv2.cores === 3 && maxLv3.cores === 7, "最高Lv2体・非最高Lv1体の盤面")
    handleAction(s, "p1", { type: "attack", instanceId: maxLv3.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "最高Lvの自スピリット2体ぶんで相手2体を破壊し1体残る")

    // 3b. 動く場面（左合体時→右合体時の連携・Q20944）：左合体で「竜人」を最高Lv扱いにしてから右合体でアタックすると数えられる
    const sCombo = game("soto-combo", false)
    const leftRyujin = putSpirit(sCombo, "p1", RYUJIN, 1) // Lv1（通常は最高Lvではない）
    const rightRyujin = putSpirit(sCombo, "p1", RYUJIN, 1) // Lv1（通常は最高Lvではない）
    combineImajin(sCombo, "p1", SOTO, { left: leftRyujin, right: rightRyujin })
    putSpirit(sCombo, "p2", VANILLA, 1)
    putSpirit(sCombo, "p2", VANILLA, 1)
    putSpirit(sCombo, "p2", VANILLA, 1)
    sCombo.phase = "attack"
    // 左合体でアタック → 竜人2体がターン中最高Lv扱い（Lv3）になる
    handleAction(sCombo, "p1", { type: "attack", instanceId: leftRyujin.instanceId })
    handleAction(sCombo, "p2", { type: "pass" })
    handleAction(sCombo, "p1", { type: "pass" })
    handleAction(sCombo, "p2", { type: "takeLife" })
    // 続けて右合体でアタック → 最高Lv扱いの2体ぶん相手2体を破壊
    handleAction(sCombo, "p1", { type: "attack", instanceId: rightRyujin.instanceId })
    assert(sCombo.players.p2.field.spirits.length === 1, "左合体で最高Lv扱いになった竜人2体が isMaxLevel で数えられ相手2体破壊")

    // 3c. 動かない場面：最高Lvの自スピリットが0体 → 相手は1体も破壊されない
    const sNg = game("soto-ng", false)
    putSpirit(sNg, "p1", SHINOU, 1) // 最大Lv2・Lv1
    const hostNg = putSpirit(sNg, "p1", RYUJIN, 3) // 最大Lv3・Lv2
    combineImajin(sNg, "p1", SOTO, { right: hostNg })
    putSpirit(sNg, "p2", VANILLA, 1)
    putSpirit(sNg, "p2", VANILLA, 2)
    sNg.phase = "attack"
    handleAction(sNg, "p1", { type: "attack", instanceId: hostNg.instanceId })
    assert(sNg.players.p2.field.spirits.length === 2, "最高Lvが0体なので相手は1体も破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1607）")
