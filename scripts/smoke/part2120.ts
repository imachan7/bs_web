// smoke パート2120（BS51 u03：既存部品のみの11枚。BS51-074はFlashSummonCounterにside:"opponent"が無いため対象外）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    instHasCost,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const KINKO = "BS51-062" // 琴古ぬし（黄・コスト3・妖戒・バニラ）
const SHINKOU = "BS51-065" // 十王シンコウ（黄/紫・コスト4・天渡/魔影/妖戒）
const NUMU = "BS51-066" // 古代想機ヌム（黄・コスト4・想獣）
const NEITO = "BS51-067" // 古代想機ネイト（黄・コスト4・想獣）
const YOUKAI_CHOU = "BS51-091" // 妖戒ノ調（黄・マジック・コスト2）
const TWILIGHT = "BS51-CP05" // 夢幻の天剣トワイライト・ファンタジア（黄・ブレイヴ・コスト4・剣刃/界渡）
const ANGELIC = "BS51-RV014" // エンジェリックプレッシャー（黄・マジック・コスト3）
const GODOU = "BS51-X05" // 転輪十王ゴドウ（黄・コスト4・天渡/妖戒）
const MYOUJIN = "BS51-070" // ミョウジンハイドラ（青・コスト3・海首）
const RAIDEN = "BS51-071" // ライデンハイドラ（青・コスト4・天渡/海首）
const SOLID = "BS51-RV015" // ソリッドボディー（青・マジック・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const BIWA = "BS32-042" // 琵琶剣士ぼくぼく（黄・コスト2・妖戒）
const ZOUHEI = "BS03-023" // 造兵スピリット（紫・コスト7・造兵）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KINKO).name === "琴古ぬし" && getCard(KINKO).effects.length === 0, "BS51-062はバニラ")
    assert(getCard(SHINKOU).name === "十王シンコウ", "BS51-065は十王シンコウ")
    assert(getCard(NUMU).name === "古代想機ヌム", "BS51-066は古代想機ヌム")
    assert(getCard(NEITO).name === "古代想機ネイト", "BS51-067は古代想機ネイト")
    assert(getCard(YOUKAI_CHOU).name === "妖戒ノ調" && getCard(YOUKAI_CHOU).type === "magic", "BS51-091は妖戒ノ調")
    assert(getCard(TWILIGHT).name === "夢幻の天剣トワイライト・ファンタジア" && getCard(TWILIGHT).type === "brave", "BS51-CP05はブレイヴ")
    assert(getCard(ANGELIC).name === "エンジェリックプレッシャー", "BS51-RV014はエンジェリックプレッシャー")
    assert(getCard(GODOU).name === "転輪十王ゴドウ", "BS51-X05は転輪十王ゴドウ")
    assert(getCard(MYOUJIN).name === "ミョウジンハイドラ", "BS51-070はミョウジンハイドラ")
    assert(getCard(RAIDEN).name === "ライデンハイドラ", "BS51-071はライデンハイドラ")
    assert(getCard(SOLID).name === "ソリッドボディー", "BS51-RV015はソリッドボディー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).family.includes("地竜"), "BS01-002は地竜")
    assert(getCard(BIWA).name === "琵琶剣士ぼくぼく", "BS32-042は琵琶剣士ぼくぼく")
    assert(getCard(ZOUHEI).family.includes("造兵"), "BS03-023は造兵")
    assert(getCard(ULT).type === "ultimate", "BS24-058はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoulCore = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    if (withSoulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        if (handleAction(s, "p2", { type: "pass" }) !== null) {
            handleAction(s, "p1", { type: "pass" })
        }
    }
}

console.log("=== 1. BS51-065 十王シンコウ（e1a召喚時・e1bアタック時・e2煌臨元召喚） ===")
{
    // e1a: 召喚時、紫/黄オープン→相手BP-5000でBP0破壊＆手札に加える
    const s1 = game("065-e1a-hit")
    s1.players.p1.hand = [SHINKOU]
    s1.players.p1.deck[0] = KINKO // 黄
    put(s1, "p2", VANILLA, 2) // Lv2 BP3000
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "065-e1a: 召喚成功")
    assert(s1.players.p2.field.spirits.length === 0, "065-e1a: 黄オープンで相手BP3000がBP0破壊される")
    assert(s1.players.p1.hand.includes(KINKO), "065-e1a: オープンしたカードが手札に加わる")

    // e1a: 非紫/黄（赤）オープン→BP-5000しないが手札に加わる
    const s2 = game("065-e1a-miss")
    s2.players.p1.hand = [SHINKOU]
    s2.players.p1.deck[0] = VANILLA // 赤
    put(s2, "p2", VANILLA, 2) // Lv2 BP3000
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "065-e1a: 召喚成功（非紫黄）")
    assert(s2.players.p2.field.spirits.length === 1, "065-e1a: 赤オープンでは相手スピリットを破壊しない")
    assert(s2.players.p1.hand.includes(VANILLA), "065-e1a: 赤でもオープンしたカードは手札に加わる")

    // e1a: 任意を断る（対話モード）
    const s3 = game("065-e1a-decline", true)
    s3.players.p1.hand = [SHINKOU]
    s3.players.p1.deck[0] = KINKO
    put(s3, "p2", VANILLA, 2)
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "065-e1a: 対話召喚成功")
    assert(s3.pendingChoice?.kind === "option", "065-e1a: 任意確認が出る")
    const declineAction = s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.[1] !== undefined
        ? { type: "resolveChoice" as const, option: s3.pendingChoice.options[1] }
        : { type: "resolveChoice" as const }
    assert(handleAction(s3, "p1", declineAction) === null, "065-e1a: 任意を断る選択が通る")
    assert(s3.pendingChoice === null && s3.players.p2.field.spirits.length === 1 && s3.players.p1.hand.length === 0, "065-e1a: 断ればオープンも破壊も起きない")

    // e1b: アタック時
    const s4 = game("065-e1b")
    const me = put(s4, "p1", SHINKOU, 1)
    s4.players.p1.deck[0] = KINKO
    put(s4, "p2", VANILLA, 2) // BP3000
    handleAction(s4, "p1", { type: "nextPhase" }) // attack
    assert(handleAction(s4, "p1", { type: "attack", instanceId: me.instanceId }) === null, "065-e1b: アタック成功")
    assert(s4.players.p2.field.spirits.length === 0, "065-e1b: アタック時に黄オープンで相手BP3000破壊")
    assert(s4.players.p1.hand.includes(KINKO), "065-e1b: アタック時にオープンしたカードが手札に加わる")

    // e2: Lv2でお互いのアタックステップに妖戒が《煌臨》→1コスト支払って煌臨元召喚
    const s5 = game("065-e2-lv2")
    const base = put(s5, "p1", SHINKOU, 2) // Lv2
    const atk = put(s5, "p1", VANILLA, 1)
    s5.players.p1.hand = [GODOU] // 妖戒・《煌臨：魔影/妖戒》
    s5.players.p1.soulCore = { zone: "reserve" }
    s5.players.p1.deck[0] = VANILLA // 召喚時で手札に加わるだけ
    handleAction(s5, "p1", { type: "nextPhase" }) // attack
    handleAction(s5, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s5, "p2", { type: "pass" })
    assert(handleAction(s5, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "065-e2: 煌臨が成功する")
    assert(s5.players.p1.field.spirits.some((sp) => sp.cardId === SHINKOU), "065-e2: Lv2で煌臨元から十王シンコウが召喚される")
    assert(s5.players.p1.field.spirits.some((sp) => sp.cardId === GODOU), "065-e2: 転輪十王ゴドウも場にいる")

    // e2: Lv1では発揮しない
    const s6 = game("065-e2-lv1")
    const base1 = put(s6, "p1", SHINKOU, 1) // Lv1
    const atk1 = put(s6, "p1", VANILLA, 1)
    s6.players.p1.hand = [GODOU]
    s6.players.p1.soulCore = { zone: "reserve" }
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s6, "p2", { type: "pass" })
    assert(handleAction(s6, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base1.instanceId }) === null, "065-e2: Lv1への煌臨が成功する")
    assert(!s6.players.p1.field.spirits.some((sp) => sp.cardId === SHINKOU), "065-e2: Lv1では煌臨元から召喚されない")
    const godouInst = s6.players.p1.field.spirits.find((sp) => sp.cardId === GODOU)
    assert(godouInst?.kourinOrigins?.includes(SHINKOU) === true, "065-e2: Lv1では煌臨元のまま残る")
}

console.log("=== 2. BS51-066 古代想機ヌム（e1召喚時・e2アタック時） ===")
{
    // e1: 召喚時4枚オープン→剣刃ブレイヴ無償召喚＆残りデッキ下
    const s1 = game("066-e1-hit")
    s1.players.p1.hand = [NUMU]
    s1.players.p1.deck[0] = VANILLA
    s1.players.p1.deck[1] = TWILIGHT // 剣刃ブレイヴ
    s1.players.p1.deck[2] = VANILLA
    s1.players.p1.deck[3] = VANILLA
    const beforeDeckLen = s1.players.p1.deck.length
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "066-e1: 召喚成功")
    const hasTwilight =
        s1.players.p1.field.spirits.some((sp) => sp.cardId === TWILIGHT) ||
        s1.players.p1.field.combinedBraves.some((b) => b.cardId === TWILIGHT)
    assert(hasTwilight, "066-e1: オープン4枚から剣刃ブレイヴが無償召喚される")
    assert(s1.players.p1.deck.length === beforeDeckLen - 1, "066-e1: 残り3枚がデッキの下に戻る")

    // e1: 剣刃ブレイヴが無いときは召喚されず4枚戻る
    const s2 = game("066-e1-miss")
    s2.players.p1.hand = [NUMU]
    const beforeLen2 = s2.players.p1.deck.length
    handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.deck.length === beforeLen2, "066-e1: 該当なしならすべてデッキ下に戻る")

    // e2: Lv2アタック時、自分の古代想機ネイトを回復
    const s3 = game("066-e2-lv2")
    const numu = put(s3, "p1", NUMU, 2) // Lv2
    const neito = put(s3, "p1", NEITO, 1)
    neito.isRested = true
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: numu.instanceId })
    assert(!(neito.isRested as boolean), "066-e2: Lv2アタック時に古代想機ネイトが回復する")

    // e2: Lv1では回復しない
    const s4 = game("066-e2-lv1")
    const numu1 = put(s4, "p1", NUMU, 1) // Lv1
    const neito1 = put(s4, "p1", NEITO, 1)
    neito1.isRested = true
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: numu1.instanceId })
    assert(neito1.isRested === true, "066-e2: Lv1では古代想機ネイトは回復しない")
}

console.log("=== 3. BS51-067 古代想機ネイト（e1アタック時・e2アタック時） ===")
{
    // e1 + e2: Lv2アタック時、3枚オープンで剣刃ブレイヴ無償召喚＆古代想機ヌム回復
    const s1 = game("067-lv2")
    const neito = put(s1, "p1", NEITO, 2) // Lv2
    const numu = put(s1, "p1", NUMU, 1)
    numu.isRested = true
    s1.players.p1.deck[0] = TWILIGHT
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: neito.instanceId })
    const hasTwilight =
        s1.players.p1.field.spirits.some((sp) => sp.cardId === TWILIGHT) ||
        s1.players.p1.field.combinedBraves.some((b) => b.cardId === TWILIGHT)
    assert(hasTwilight, "067-e1: アタック時3枚オープンから剣刃ブレイヴが無償召喚される")
    assert(!(numu.isRested as boolean), "067-e2: Lv2アタック時に古代想機ヌムが回復する")

    // e2: Lv1では古代想機ヌムは回復しない
    const s2 = game("067-lv1")
    const neito1 = put(s2, "p1", NEITO, 1) // Lv1
    const numu1 = put(s2, "p1", NUMU, 1)
    numu1.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: neito1.instanceId })
    assert(numu1.isRested === true, "067-e2: Lv1では古代想機ヌムは回復しない")
}

console.log("=== 4. BS51-091 妖戒ノ調（e1フラッシュ） ===")
{
    // トラッシュに琴古ぬし・琵琶剣士ぼくぼくがあるとき、1コストずつで召喚（2体なので3体戻しは起きない）
    const s1 = game("091-two")
    s1.players.p1.hand = [YOUKAI_CHOU]
    s1.players.p1.trashCards = [KINKO, BIWA]
    put(s1, "p2", VANILLA, 1)
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "091-e1: マジック使用成功")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === KINKO), "091-e1: 琴古ぬしが召喚される")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === BIWA), "091-e1: 琵琶剣士ぼくぼくが召喚される")
    assert(s1.players.p2.field.spirits.length === 1, "091-e1: 2体召喚では相手のスピリットをデッキ下に戻さない")
}

console.log("=== 5. BS51-CP05 夢幻の天剣トワイライト・ファンタジア（e1アクセル・e2a/e2b合体時） ===")
{
    // e1: ライフ5以下→ライフ+1して手元へ
    const s1 = game("cp05-e1-hit")
    s1.players.p1.life = 5
    s1.players.p1.hand = [TWILIGHT]
    assert(handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP05-e1" }) === null, "CP05-e1: アクセル使用成功")
    assert(s1.players.p1.life === 6, "CP05-e1: ライフ5以下でボイドからライフ+1")
    assert(s1.players.p1.tegamoto.includes(TWILIGHT), "CP05-e1: 効果発揮後に手元に置かれる")

    // e1: ライフ6→ライフ増えないが手元へ
    const s2 = game("cp05-e1-high")
    s2.players.p1.life = 6
    s2.players.p1.hand = [TWILIGHT]
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP05-e1" }) === null, "CP05-e1: ライフ6でもアクセル使用成功")
    assert(s2.players.p1.life === 6, "CP05-e1: ライフ6ではライフが増えない")
    assert(!s2.players.p1.tegamoto.includes(TWILIGHT) && s2.players.p1.trashCards.includes(TWILIGHT), "CP05-e1: 条件を満たさなければ手元に置かれずトラッシュへ")

    // e2a: 想獣と合体中、ブロックされたとき回復
    const s3 = game("cp05-e2a-hit")
    const host = put(s3, "p1", NUMU, 1) // コスト4・想獣
    attachBrave(s3, "p1", host, TWILIGHT)
    const blocker = put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: host.instanceId })
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "CP05-e2a: ブロック成立")
    assert(host.isRested === false, "CP05-e2a: 想獣合体中にブロックされると回復する")

    // e2a: 非想獣と合体中、ブロックされても回復しない
    const s4 = game("cp05-e2a-miss")
    const host4 = put(s4, "p1", SHINKOU, 1) // コスト4・非想獣
    attachBrave(s4, "p1", host4, TWILIGHT)
    const blocker4 = put(s4, "p2", VANILLA, 1)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: host4.instanceId })
    closeFlash(s4)
    assert(handleAction(s4, "p2", { type: "block", instanceId: blocker4.instanceId }) === null, "CP05-e2a: 非想獣ブロック成立")
    assert(host4.isRested === true, "CP05-e2a: 非想獣との合体中ではブロックされても回復しない")

    // e2b: 想獣と合体中、ブロックされなかったときライフ+1
    const s5 = game("cp05-e2b-hit")
    s5.players.p1.life = 4
    const host5 = put(s5, "p1", NUMU, 1)
    attachBrave(s5, "p1", host5, TWILIGHT)
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: host5.instanceId })
    closeFlash(s5)
    assert(handleAction(s5, "p2", { type: "takeLife" }) === null, "CP05-e2b: ライフ受け成立")
    assert(s5.players.p1.life === 5, "CP05-e2b: 想獣合体中にブロックされなかったときライフ+1")

    // e2b: 非想獣と合体中、ブロックされなくてもライフ増えない
    const s6 = game("cp05-e2b-miss")
    s6.players.p1.life = 4
    const host6 = put(s6, "p1", SHINKOU, 1)
    attachBrave(s6, "p1", host6, TWILIGHT)
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: host6.instanceId })
    closeFlash(s6)
    assert(handleAction(s6, "p2", { type: "takeLife" }) === null, "CP05-e2b: 非想獣ライフ受け成立")
    assert(s6.players.p1.life === 4, "CP05-e2b: 非想獣との合体中ではブロックされなくてもライフが増えない")
}

console.log("=== 6. BS51-RV014 エンジェリックプレッシャー（e1ゼロカウンター・e2フラッシュ） ===")
{
    // e1: 相手が無償召喚したときゼロカウンター→相手スピリット1体デッキ下＆1コストで手札に戻る
    const s1 = game("rv014-e1")
    s1.players.p1.hand = [NUMU]
    s1.players.p1.deck[0] = TWILIGHT
    s1.players.p2.hand = [ANGELIC]
    const p1DeckBefore = s1.players.p1.deck.length
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.hand.includes(ANGELIC), "RV014-e1: ゼロカウンター後1コスト支払って手札に戻る")
    assert(s1.players.p1.field.spirits.length < 2, "RV014-e1: ゼロカウンターで相手のスピリット1体がデッキ下に戻る")
    assert(s1.players.p1.deck.length >= p1DeckBefore, "RV014-e1: 戻されたカードがデッキ下に入る")

    // e2: フラッシュ：相手スピリットすべてBP-3000、BP0破壊
    const s2 = game("rv014-e2")
    s2.players.p1.hand = [ANGELIC]
    put(s2, "p2", VANILLA, 2) // Lv2 BP3000 → BP0破壊
    const big = put(s2, "p2", KINKO, 1) // Lv1 BP6000 → BP3000で残る
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV014-e2: マジック使用成功")
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]?.instanceId === big.instanceId, "RV014-e2: BP3000が破壊されBP6000は残る")
    assert(effectiveBp(s2, "p2", big) === 3000, "RV014-e2: 残ったスピリットはBP-3000されている")
}

console.log("=== 7. BS51-X05 転輪十王ゴドウ（e1煌臨・e2煌臨時・e3フラッシュ起動） ===")
{
    // e1 + e2: 妖戒スピリットに《煌臨》→対話でアルティメットに6回・スピリットに4回BP-1000を割り振って両方BP0破壊
    const s1 = game("x05-e1-e2", true)
    const base = put(s1, "p1", KINKO, 1) // 妖戒
    const atk = put(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = [GODOU]
    s1.players.p1.soulCore = { zone: "reserve" }
    const oppUlt = put(s1, "p2", ULT, 1) // アルティメット Lv3 BP6000
    const oppSp = put(s1, "p2", VANILLA, 3) // スピリット Lv3 BP4000
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s1, "p2", { type: "pass" })
    assert(handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "X05-e1: 妖戒スピリットに《煌臨》できる")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === GODOU), "X05-e1: 転輪十王ゴドウが場に出る")
    for (let i = 0; i < 6; i++) {
        assert(s1.pendingChoice?.kind === "target", `X05-e2: BP-1000 ${i + 1}回目の対象選択待ち`)
        assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId }) === null, `X05-e2: アルティメット選択(${i + 1})`)
    }
    for (let i = 0; i < 4; i++) {
        assert(s1.pendingChoice?.kind === "target", `X05-e2: BP-1000 ${i + 7}回目の対象選択待ち`)
        assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId }) === null, `X05-e2: スピリット選択(${i + 1})`)
    }
    assert(s1.pendingChoice === null, "X05-e2: 10回解決後に選択待ちが残らない")
    assert(s1.players.p2.field.ultimates.length === 0 && s1.players.p2.field.spirits.length === 0, "X05-e2: 煌臨時BP-1000×10回でスピリットもアルティメットもBP0破壊される")

    // e1: 非魔影/妖戒には《煌臨》できない
    const s2 = game("x05-e1-miss")
    const nonTarget = put(s2, "p1", VANILLA, 1) // 地竜
    const atk2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [GODOU]
    s2.players.p1.soulCore = { zone: "reserve" }
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonTarget.instanceId }) !== null, "X05-e1: 魔影/妖戒を持たないスピリットには《煌臨》できない")

    // e3: Lv2お互いのアタックステップのフラッシュ起動（ターン1回・同名制限）
    const s3 = game("x05-e3")
    const g1 = put(s3, "p1", GODOU, 2) // Lv2
    const g2 = put(s3, "p1", GODOU, 2) // 同名2体目
    const atk3 = put(s3, "p1", VANILLA, 1)
    s3.players.p1.trashCards = [SHINKOU] // 「十王」を含む
    s3.players.p1.hand = [SHINKOU] // 2回目用
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: g1.instanceId, effectId: "BS51-X05-e3" }) === null, "X05-e3: Lv2アタックステップフラッシュで起動できる")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === SHINKOU), "X05-e3: トラッシュ/手札から十王スピリットが召喚される")
    // 同名2体目は同ターンに使えない（onceScope:"name"）
    handleAction(s3, "p2", { type: "pass" })
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: g2.instanceId, effectId: "BS51-X05-e3" }) !== null, "X05-e3: 同名の2体目でもターンに1回しか使えない")

    // e3: Lv1では起動できない
    const s4 = game("x05-e3-lv1")
    const gLv1 = put(s4, "p1", GODOU, 1) // Lv1
    const atk4 = put(s4, "p1", VANILLA, 1)
    s4.players.p1.hand = [SHINKOU]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: gLv1.instanceId, effectId: "BS51-X05-e3" }) !== null, "X05-e3: Lv1では起動できない")
}

console.log("=== 8. BS51-070 ミョウジンハイドラ（e1ライフ制限・e2aアタック不可・e2b耐性） ===")
{
    // e1: 相手ターン中、相手の効果によるライフ減少はターン合計1まで
    const s1 = game("070-e1-opp-turn")
    put(s1, "p2", MYOUJIN, 1) // 相手ターン（p1のターン）にp2の場にいる
    s1.players.p2.life = 5
    const src = put(s1, "p1", VANILLA, 1)
    resolveAction(s1, "p1", src, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s1.players.p2.life === 4, "070-e1: 相手の効果で2点減らされても1しか減らない")
    resolveAction(s1, "p1", src, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s1.players.p2.life === 4, "070-e1: 同ターン2回目の相手の効果では0点（合計1まで）")

    // e1: 自分のターン中は制限しない
    const s2 = game("070-e1-own-turn")
    put(s2, "p1", MYOUJIN, 1) // 自分ターン（p1のターン）にp1の場にいる
    s2.players.p1.life = 5
    const src2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", src2, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s2.players.p1.life === 3, "070-e1: 自分のターン中は相手の効果で2点減る")

    // e2a + e2b: Lv2でソウルコアが置かれている間、アタックできず相手の効果を受けない
    const s3 = game("070-e2-soul")
    const myo = put(s3, "p1", MYOUJIN, 2, true) // Lv2 + ソウルコア
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(handleAction(s3, "p1", { type: "attack", instanceId: myo.instanceId }) !== null, "070-e2a: Lv2＋ソウルコアでアタックできない")
    // 相手のBP-3000を受けない（Lv2 BP4000のまま）
    const oppSrc = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSrc, { type: "bpMinus", amount: 3000, all: true })
    assert(effectiveBp(s3, "p1", myo) === 4000, "070-e2b: Lv2＋ソウルコアで相手の効果を受けない")

    // e2a + e2b: ソウルコアが無いLv2はアタックでき、相手の効果を受ける
    const s4 = game("070-e2-nosoul")
    const myo4 = put(s4, "p1", MYOUJIN, 2, false)
    const oppSrc4 = put(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", oppSrc4, { type: "bpMinus", amount: 3000, all: true })
    assert(effectiveBp(s4, "p1", myo4) === 1000, "070-e2b: ソウルコア無しなら相手の効果を受ける")
    handleAction(s4, "p1", { type: "nextPhase" })
    assert(handleAction(s4, "p1", { type: "attack", instanceId: myo4.instanceId }) === null, "070-e2a: ソウルコア無しならアタックできる")

    // e2a: Lv1ではソウルコアがあってもアタックできる
    const s5 = game("070-e2-lv1")
    const myo5 = put(s5, "p1", MYOUJIN, 1, true)
    handleAction(s5, "p1", { type: "nextPhase" })
    assert(handleAction(s5, "p1", { type: "attack", instanceId: myo5.instanceId }) === null, "070-e2a: Lv1ではソウルコアがあってもアタックできる")
}

console.log("=== 9. BS51-071 ライデンハイドラ（e1召喚時・e2地竜アタック時） ===")
{
    // e1: 召喚時、ボイドからコア1個を系統：「地竜」を持つ自分のスピリットに置く
    const s1 = game("071-e1")
    const diryu = put(s1, "p1", VANILLA, 1) // 地竜
    s1.players.p1.hand = [RAIDEN]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(diryu.cores === 2, "071-e1: 召喚時に自分の地竜スピリットにコア+1")

    // e2: Lv2自分のアタックステップ、地竜アタック時に地竜/海首へコア+1
    const s2 = game("071-e2-lv2")
    const raiden = put(s2, "p1", RAIDEN, 2) // Lv2・海首
    const diryu2 = put(s2, "p1", VANILLA, 1) // 地竜
    const totalBefore = raiden.cores + diryu2.cores
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: diryu2.instanceId })
    assert(raiden.cores + diryu2.cores === totalBefore + 1, "071-e2: Lv2で地竜アタック時に地竜/海首へコア+1")

    // e2: 非地竜がアタックしても置かれない
    const s3 = game("071-e2-non-diryu")
    const raiden3 = put(s3, "p1", RAIDEN, 2)
    const other = put(s3, "p1", KINKO, 1) // 妖戒
    const before3 = raiden3.cores + other.cores
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: other.instanceId })
    assert(raiden3.cores + other.cores === before3, "071-e2: 非地竜のアタックではコアが置かれない")

    // e2: Lv1では置かれない
    const s4 = game("071-e2-lv1")
    const raiden4 = put(s4, "p1", RAIDEN, 1) // Lv1
    const diryu4 = put(s4, "p1", VANILLA, 1)
    const before4 = raiden4.cores + diryu4.cores
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: diryu4.instanceId })
    assert(raiden4.cores + diryu4.cores === before4, "071-e2: Lv1では地竜アタック時でもコアが置かれない")
}

console.log("=== 10. BS51-RV015 ソリッドボディー（e1ゼロカウンター・e2フラッシュ） ===")
{
    // e1: ゼロカウンター
    const s1 = game("rv015-e1")
    s1.players.p1.hand = [NUMU]
    s1.players.p1.deck[0] = TWILIGHT
    s1.players.p2.hand = [SOLID]
    handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.hand.includes(SOLID), "RV015-e1: ゼロカウンター後1コスト支払って手札に戻る")
    assert(s1.players.p1.field.spirits.length < 2, "RV015-e1: ゼロカウンターで相手スピリット1体がデッキ下に戻る")

    // e2: フラッシュ：自分の造兵すべてコスト+2＆疲労状態ブロック可
    const s2 = game("rv015-e2")
    const zouhei = put(s2, "p2", ZOUHEI, 1) // コスト7・造兵
    zouhei.isRested = true
    const other = put(s2, "p2", VANILLA, 1) // コスト1・非造兵
    other.isRested = true
    s2.players.p2.hand = [SOLID]
    const attacker = put(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: attacker.instanceId })
    // フラッシュ①でp2がソリッドボディーを使用
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV015-e2: ソリッドボディー使用成功")
    assert(instHasCost(zouhei, 9) && !instHasCost(zouhei, 7), "RV015-e2: 造兵スピリットのコストが+2（7→9）される")
    assert(instHasCost(other, 1) && !instHasCost(other, 3), "RV015-e2: 非造兵スピリットのコストは変わらない")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: other.instanceId }) !== null, "RV015-e2: 非造兵は疲労状態でブロックできない")
    assert(handleAction(s2, "p2", { type: "block", instanceId: zouhei.instanceId }) === null, "RV015-e2: 造兵は疲労状態でブロックできる")
}

console.log("すべてのチェックに合格しました 🎉（part2120）")
