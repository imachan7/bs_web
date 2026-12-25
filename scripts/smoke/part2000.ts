// smoke パート2000（BS45 u02 の15枚：BS45-036〜077。docs/design/BS45_UNITS_basic.md u02）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
    fireTrigger,
    fireStepTriggers,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { countSymbols } from "../../shared/rules/symbols"
import { hasHeavyArmorAgainst, hasSuperArmorAgainst } from "../../shared/rules/armor"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-098" // 燃えさかる戦場（ネクサス）
const RAMDIEL = "BS43-X05" // 土の熾天使ラムディエル
const COST4 = "BS32-050" // ブル庵和尚（コスト4）
const COST5 = "BS32-025" // 異牙忍カンガル（コスト5）
const COST7 = "BS03-068" //フォルトロス（コスト7）
const COST9 = "BS33-059" // マッコウセラス（コスト9）
const YELLOW_KOURIN = "BSC30-013" // 戦国姫 凪沙（黄・《煌臨：コスト1以上》相手のアタックステップ）
const COST9_KOURIN = "SD41-X01" // 魔界幻龍ジークフリード・ネクロ（コスト9・《煌臨》持ち）
const KIJU = "BS31-038" // カッタースワロー（系統「機獣」）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        ["BS45-036", "ライラプス・チェイサー"], ["BS45-037", "セブンシスターズ マイア"], ["BS45-082", "機獣魔神"],
        ["BS45-043", "バタつきパンタフライ"], ["BS45-053", "土の天使モリディエル"], ["BS45-054", "エジットの天使アナエル"],
        ["BS45-073", "エジットの天使ティティエル"], ["BS45-075", "エジットの天使長ネフェリエル"], ["BS45-056", "砂海兵スナケッド"],
        ["BS45-060", "砂海兵カンズィール"], ["BS45-065", "スフィンクス・ゴレム"], ["BS45-067", "ナイラック・ハイドラ"],
        ["BS45-068", "砂海戦士バカラシード"], ["BS45-076", "砂海王子ナミルネス"], ["BS45-077", "砂海の武王ビャッコウラー"],
        [VANILLA, "ロクケラトプス"], [RAMDIEL, "土の熾天使ラムディエル"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
    assert(getCard("BS45-043").effects.length === 0, "BS45-043 は効果なし")
    assert(getCard(COST5).cost === 5 && getCard(COST7).cost === 7 && getCard(COST9).cost === 9, "コスト5/7/9の詰め物")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((i) => i.cardId === cardId)
}

// 選択待ちを「発動する／はい／先頭」で答え続ける（対話場面の再開確認用）
function answerAll(s: GameState, prefer?: string): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (prefer && pc.options?.find((o) => o.includes(prefer)))
                ?? pc.options?.find((o) => o.includes("発動する")) ?? pc.options?.[0]
            act(s, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS45-036：相手による破壊時、相手スピリットをデッキの下へ＋自身は手札へ ===")
{
    const s = game("036a")
    const me = put(s, "p1", "BS45-036", 1)
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ライラプス" } })
    assert(!onField(s, "p2", VANILLA), "036: 相手スピリットはデッキの下へ戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "036: デッキの一番下にある")
    assert(!onField(s, "p1", "BS45-036") && s.players.p1.hand.includes("BS45-036"), "036: 自身はトラッシュでなく手札に戻る")
    assert(!s.players.p1.trashCards.includes("BS45-036"), "036: トラッシュには行かない")
    void me
}
{
    // 自分の効果による破壊では発揮しない
    const s = game("036b")
    put(s, "p1", "BS45-036", 1)
    put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "destroy", count: 1, all: true, anySide: true, filter: { nameContains: "ライラプス" } })
    assert(onField(s, "p2", VANILLA), "036: 自分による破壊では相手スピリットは戻らない")
    assert(s.players.p1.trashCards.includes("BS45-036"), "036: 自分による破壊ではトラッシュへ")
}

console.log("=== 2. BS45-037：【重装甲：赤/紫】付与とブロック時BP+5000・回復 ===")
{
    const s = game("037a")
    const me = put(s, "p1", "BS45-037", 2) // Lv2
    const ally = put(s, "p1", KIJU, 1)
    const other = put(s, "p1", VANILLA, 1)
    assert(spiritHasKeyword(s, "p1", ally, "heavyArmor"), "037: 機獣の味方に【重装甲】が付く")
    assert(hasHeavyArmorAgainst(ally, ["red"], s) && hasHeavyArmorAgainst(ally, ["purple"], s) && !hasHeavyArmorAgainst(ally, ["green"], s), "037: 赤/紫の重装甲")
    assert(!spiritHasKeyword(s, "p1", other, "heavyArmor"), "037: 機獣/剣獣でない味方には付かない")
    assert(spiritHasKeyword(s, "p1", me, "heavyArmor"), "037: 自身（機獣/剣獣）にも付く")
}
{
    // ブロック時：BP+5000（バトルの間）＋ターンに1回回復
    const s = game("037b")
    const atk = put(s, "p2", COST9, 1)
    const me = put(s, "p1", "BS45-037", 2)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    answerAll(s)
    assert(effectiveBp(s, "p1", me) === 6000 + 5000, `037: ブロック時BP+5000（${effectiveBp(s, "p1", me)}）`)
    assert(me.isRested !== true, "037: ブロック時に回復する")
    me.isRested = true
    fireTrigger(s, "p1", me, "onBlock", "blocker")
    assert(me.isRested === true, "037: ターンに1回なので2回目のブロックでは回復しない")
}

console.log("=== 3. BS45-082：異魔神ブレイヴ右【超装甲：黄/青】・左【重装甲：紫/白】 ===")
for (const side of ["right", "left"] as const) {
    const s = game(`082${side}`)
    const host = put(s, "p1", COST4, 1)
    const brave = createInstance("BS45-082", s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: side, instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    if (side === "right") {
        assert(spiritHasKeyword(s, "p1", host, "superArmor"), "082: 右合体中【超装甲】")
        assert(hasSuperArmorAgainst(s, host, ["yellow"]) && hasSuperArmorAgainst(s, host, ["blue"]) && !hasSuperArmorAgainst(s, host, ["red"]), "082: 黄/青の超装甲")
    } else {
        assert(spiritHasKeyword(s, "p1", host, "heavyArmor"), "082: 左合体中【重装甲】")
        assert(hasHeavyArmorAgainst(host, ["purple"], s) && hasHeavyArmorAgainst(host, ["white"], s) && !hasHeavyArmorAgainst(host, ["red"], s), "082: 紫/白の重装甲")
    }
}

console.log("=== 4. BS45-053：召喚時オープン（ラムディエル回収・残りはデッキの上）／Lv3アタック時BP-10000破壊 ===")
{
    const s = game("053a", true)
    s.players.p1.deck = [RAMDIEL, VANILLA, VANILLA, COST4, ...s.players.p1.deck]
    s.players.p1.hand = ["BS45-053"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s) // 任意の発動確認→順番選択まで答える
    assert(s.players.p1.hand.includes(RAMDIEL), "053: ラムディエルを手札に加えた")
    assert(onField(s, "p1", "BS45-053"), "053: 召喚されている")
    assert(s.players.p1.deck.length === 43, `053: 残り3枚はデッキの上に戻る（${s.players.p1.deck.length}）`)
}
{
    // 断った場面：オープンしない
    const s = game("053b", true)
    s.players.p1.hand = ["BS45-053"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    if (s.pendingChoice?.kind === "option") {
        act(s, s.pendingChoice.pid, { type: "resolveChoice" }) // 任意効果を断る（スキップ）
    }
    answerAll(s)
    assert(s.players.p1.deck.length === 40, "053: 断ればデッキは減らない")
}
{
    const s = game("053c")
    const me = put(s, "p1", "BS45-053", 3) // Lv3
    put(s, "p2", VANILLA, 1) // BP2000→BP0で破壊
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(!onField(s, "p2", VANILLA) && s.players.p2.trashCards.includes(VANILLA), "053: BP0になった相手スピリットを破壊")
}
{
    // Lv2ではアタック時効果なし
    const s = game("053d")
    const me = put(s, "p1", "BS45-053", 2)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(onField(s, "p2", VANILLA), "053: Lv2ではBP-しない")
}

console.log("=== 5. BS45-054：バースト召喚＋トラッシュの[ソウルコア]／Lv2アタック時回復 ===")
{
    const s = game("054a")
    enableSoulCore(s, { zone: "trash" })
    s.players.p1.burst = "BS45-054"
    put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ロクケラトプス" } })
    answerAll(s)
    assert(onField(s, "p1", "BS45-054"), "054: バーストで召喚された")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "BS45-054")!
    assert(me.soulCoreOn === true, "054: トラッシュの[ソウルコア]が置かれた")
}
{
    // 同じターンに同名のカードを別に召喚していても、[ソウルコア]はバーストで召喚したほうに置く
    const s = game("054a2", true)
    enableSoulCore(s, { zone: "trash" })
    s.players.p1.burst = "BS45-054"
    const other = put(s, "p1", "BS45-054", 2)
    other.summonedTurn = s.turn
    put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ロクケラトプス" } })
    answerAll(s)
    assert(onField(s, "p1", "BS45-054"), "054（同名あり）: バーストで召喚された")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "BS45-054" && i.instanceId !== other.instanceId)!
    assert(me.soulCoreOn === true, "054（同名あり）: トラッシュの[ソウルコア]が置かれた")
}
{
    // セット中を相手に破棄されたとき条件無視で発動できる
    const s = game("054b")
    s.players.p1.burst = "BS45-054"
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    answerAll(s)
    assert(onField(s, "p1", "BS45-054"), "054: 破棄時にバースト条件を無視して発動・召喚")
}
{
    const s = game("054c")
    const me = put(s, "p1", "BS45-054", 3) // Lv2
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(me.isRested !== true, "054: Lv2アタック時に回復する（ターンに1回）")
}

console.log("=== 6. BS45-073：召喚時デッキの下から1枚／Lv4メインステップ黄シンボル追加 ===")
{
    const s = game("073a")
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), COST9]
    s.players.p1.hand = ["BS45-073"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.hand.includes(COST9), "073: デッキの一番下のカードを引いた")
}
{
    const s = game("073b")
    put(s, "p1", "BS45-073", 2) // Lv4
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, `073: 自分のメインステップに黄シンボル1つ追加（${countSymbols(s.players.p1, ["yellow"])}）`)
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["yellow"]) === 0, "073: アタックステップでは追加されない")
    s.phase = "main"
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["yellow"]) === 0, "073: 相手のメインステップでは追加されない")
}


console.log("=== 7. BS45-075：召喚時下から2枚／黄スピリットの《煌臨》先／アタック・ブロック時ライフ+1回復（共有1回） ===")
{
    const s = game("075a")
    s.players.p1.deck = [...Array.from({ length: 38 }, () => VANILLA), COST9, COST7]
    s.players.p1.hand = ["BS45-075"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.hand.includes(COST9) && s.players.p1.hand.includes(COST7), "075: デッキの下から2枚引いた")
}
{
    // 《煌臨》：相手のアタックステップに黄のスピリットカードを重ねられる
    const s = game("075b")
    enableSoulCore(s)
    const me = put(s, "p1", "BS45-075", 1) // Lv3
    s.players.p1.hand = [YELLOW_KOURIN]
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p1"
    s.isFlashTiming = true
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId })
    answerAll(s)
    assert(!s.players.p1.hand.includes(YELLOW_KOURIN) && onField(s, "p1", YELLOW_KOURIN),
        `075: 黄スピリットをこのアルティメットに《煌臨》できた（err=${err}）`)
}
{
    // メインステップでは重ねられない（見出しはお互いのアタックステップ）
    const s = game("075c")
    enableSoulCore(s)
    const me = put(s, "p1", "BS45-075", 1)
    s.players.p1.hand = [YELLOW_KOURIN]
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId })
    assert(s.players.p1.hand.includes(YELLOW_KOURIN), "075: メインステップでは《煌臨》できない")
}
{
    const s = game("075d", true)
    const me = put(s, "p1", "BS45-075", 3) // Lv4
    const lifeBefore = s.players.p1.life
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(s.players.p1.life === lifeBefore + 1, "075: アタック時にボイドからコア1個をライフへ")
    assert(me.isRested !== true, "075: 置いたので回復する")
    // 同じターンにブロック側でもう一度は置けない（アタック/ブロック共有でターンに1回）
    me.isRested = true
    fireTrigger(s, "p1", me, "onBlock", "blocker")
    answerAll(s)
    assert(s.players.p1.life === lifeBefore + 1 && me.isRested === true, "075: 同じターンの2回目（ブロック時）は置けない・回復しない")
}
{
    // ブロック時だけでも置ける。断れば置かない
    const s = game("075e", true)
    const atk = put(s, "p2", VANILLA, 1)
    const me = put(s, "p1", "BS45-075", 3)
    const lifeBefore = s.players.p1.life
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    answerAll(s)
    assert(s.players.p1.life === lifeBefore + 1, "075: ブロック時にもライフへ置ける")
}
{
    const s = game("075f", true)
    const me = put(s, "p1", "BS45-075", 3)
    const lifeBefore = s.players.p1.life
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.pendingChoice?.kind === "option") act(s, s.pendingChoice.pid, { type: "resolveChoice" }) // 断る
    answerAll(s)
    assert(s.players.p1.life === lifeBefore, "075: 断ればライフに置かない")
}

console.log("=== 8. BS45-056：相手による破壊時ネクサス回収＋相手手札6枚以上で2枚まで破棄 ===")
{
    const s = game("056a", true)
    put(s, "p1", "BS45-056", 2) // Lv2
    s.players.p1.trashCards = [NEXUS, "BS01-099"]
    s.players.p2.hand = Array.from({ length: 6 }, () => VANILLA)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "スナケッド" } })
    answerAll(s) // トラッシュのネクサス選択（対話）→再開
    assert(s.players.p1.hand.length === 1 && getCard(s.players.p1.hand[0]!).type === "nexus", "056: トラッシュのネクサス1枚を手札に戻した")
    assert(s.players.p2.hand.length === 2, `056: 相手手札6枚→2枚になるよう破棄（${s.players.p2.hand.length}）`)
}
{
    // 相手手札5枚では破棄の節は出ない。Lv1では回収だけ
    const s = game("056b")
    put(s, "p1", "BS45-056", 1)
    s.players.p1.trashCards = [NEXUS]
    s.players.p2.hand = Array.from({ length: 6 }, () => VANILLA)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "スナケッド" } })
    answerAll(s)
    assert(s.players.p1.hand.includes(NEXUS), "056: Lv1でもネクサス回収")
    assert(s.players.p2.hand.length === 6, "056: Lv1では相手手札を破棄しない")
}

console.log("=== 9. BS45-060：砂海召喚でリザーブ+1（重複しない）／コスト破壊上限+1 ===")
{
    const s = game("060a")
    put(s, "p1", "BS45-060", 1)
    put(s, "p1", "BS45-060", 1) // 同名2体でも1回だけ
    const reserveBefore = s.players.p1.reserve
    s.players.p1.hand = ["BS45-056"] // 砂海兵スナケッド（コスト1・青軽減1）
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    // 召喚コスト0・維持コア1個をリザーブから置く（-1）＋効果で+1＝差し引き0
    assert(s.players.p1.reserve === reserveBefore, `060: 砂海召喚でリザーブに1個（重複なし。${reserveBefore}→${s.players.p1.reserve}）`)
}
{
    // 砂海でない召喚では置かない
    const s = game("060b")
    put(s, "p1", "BS45-060", 1)
    const reserveBefore = s.players.p1.reserve
    s.players.p1.hand = [KIJU] // コスト2
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.reserve < reserveBefore, "060: 砂海でないスピリットの召喚では置かない")
}
{
    // Lv2：自分の「コスト4以下破壊」がコスト5にも届く
    const s = game("060c")
    const src = put(s, "p1", "BS45-060", 2) // Lv2
    put(s, "p2", COST5, 1)
    resolveAction(s, "p1", src, { type: "destroy", count: 1, filter: { cost: { max: 4 } } })
    answerAll(s)
    assert(!onField(s, "p2", COST5), "060: Lv2でコスト破壊の上限+1（コスト5を破壊）")
}
{
    const s = game("060d")
    const src = put(s, "p1", "BS45-060", 1) // Lv1
    put(s, "p2", COST5, 1)
    resolveAction(s, "p1", src, { type: "destroy", count: 1, filter: { cost: { max: 4 } } })
    answerAll(s)
    assert(onField(s, "p2", COST5), "060: Lv1では上限は上がらない")
}

console.log("=== 10. BS45-065：アタック時デッキ破棄／相手による破壊時ターンに1回残る／エンドステップ回復 ===")
{
    const s = game("065a")
    const me = put(s, "p1", "BS45-065", 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    const deckBefore = s.players.p2.deck.length
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(s.players.p2.deck.length === deckBefore - 3, "065: 相手手札3枚につきデッキを3枚破棄")
}
{
    const s = game("065b")
    const me = put(s, "p1", "BS45-065", 2) // Lv2
    me.isRested = true
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "スフィンクス" } })
    answerAll(s)
    assert(onField(s, "p1", "BS45-065") && me.isRested === true, "065: 相手による破壊時、同じ状態（疲労）でフィールドに残る")
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "スフィンクス" } })
    answerAll(s)
    assert(!onField(s, "p1", "BS45-065"), "065: 同じターンの2回目の破壊では残らない")
}
{
    const s = game("065c")
    const me = put(s, "p1", "BS45-065", 1) // Lv1
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "スフィンクス" } })
    answerAll(s)
    assert(!onField(s, "p1", "BS45-065"), "065: Lv1では残らない")
    void me
}
{
    const s = game("065d")
    const me = put(s, "p1", "BS45-065", 4) // Lv3
    me.isRested = true
    s.phase = "end"
    fireStepTriggers(s, "end")
    answerAll(s)
    assert(me.isRested !== true, "065: Lv3自分のエンドステップに回復する")
}

console.log("=== 11. BS45-067：バーストでコスト5/7/9破壊＋召喚／アタック・ブロック時ネクサスにコア ===")
{
    const s = game("067a", true)
    s.players.p1.burst = "BS45-067"
    put(s, "p1", VANILLA, 1)
    for (const id of [COST4, COST5, COST7, COST9]) put(s, "p2", id, 1)
    const opp = s.players.p2.field.spirits[0]!
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ロクケラトプス" } })
    answerAll(s) // バースト発動確認→対象選択→召喚コア選択の再開
    assert(!onField(s, "p2", COST5) && !onField(s, "p2", COST7) && !onField(s, "p2", COST9), "067: コスト5/7/9の相手スピリットを1体ずつ破壊")
    assert(onField(s, "p2", COST4), "067: コスト4は破壊しない")
    assert(onField(s, "p1", "BS45-067"), "067: 効果発揮後このカードを召喚")
}
{
    // アルティメットの破壊では発動しない
    const s = game("067b")
    s.players.p1.burst = "BS45-067"
    put(s, "p1", "BS45-073", 1)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ティティエル", kinds: ["ultimate"] } })
    answerAll(s)
    assert(s.players.p1.burst === "BS45-067" && !onField(s, "p1", "BS45-067"), "067: アルティメット破壊ではバースト発動しない")
}
{
    // セット中を相手に破棄されたとき条件無視で発動できる
    const s = game("067c")
    s.players.p1.burst = "BS45-067"
    put(s, "p2", COST5, 1)
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    answerAll(s)
    assert(onField(s, "p1", "BS45-067") && !onField(s, "p2", COST5), "067: 破棄時に条件無視で発動し破壊＋召喚")
}
{
    const s = game("067d")
    const me = put(s, "p1", "BS45-067", 4) // Lv2
    const nexus = put(s, "p1", NEXUS, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(nexus.cores === 2, `067: アタック時にボイドからコア1個を自分のネクサスへ（${nexus.cores}）`)
}
{
    const s = game("067e")
    const atk = put(s, "p2", VANILLA, 1)
    const me = put(s, "p1", "BS45-067", 4)
    const nexus = put(s, "p1", NEXUS, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    passFlash(s)
    handleAction(s, "p1", { type: "block", instanceId: me.instanceId })
    answerAll(s)
    assert(nexus.cores === 2, "067: ブロック時にもネクサスへコア1個")
}

console.log("=== 12. BS45-068：バーストで最もコストの高い相手スピリット破壊＋召喚／Lv2バトル時BP+5000 ===")
{
    const s = game("068a")
    s.players.p1.burst = "BS45-068"
    put(s, "p1", "BS45-073", 1) // アルティメット破壊でも発動する
    put(s, "p2", COST5, 1)
    put(s, "p2", COST9, 1)
    put(s, "p2", "BS45-075", 1) // アルティメット（コスト6）は対象外
    const opp = s.players.p2.field.spirits[0]!
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ティティエル", kinds: ["ultimate"] } })
    answerAll(s)
    assert(!onField(s, "p2", COST9) && onField(s, "p2", COST5), "068: 最もコストの高い相手スピリット（コスト9）を破壊")
    assert(onField(s, "p2", "BS45-075"), "068: アルティメットは対象にならない")
    assert(onField(s, "p1", "BS45-068"), "068: 効果発揮後このカードを召喚")
}
{
    const s = game("068b")
    s.players.p1.burst = "BS45-068"
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    answerAll(s)
    assert(onField(s, "p1", "BS45-068"), "068: 破棄時に条件無視で発動・召喚")
}
{
    const s = game("068c")
    const me = put(s, "p1", "BS45-068", 4) // Lv2 BP20000
    assert(effectiveBp(s, "p1", me) === 20000, "068: アタックしていない間はBP+しない")
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(effectiveBp(s, "p1", me) === 25000, `068: アタック時BP+5000（${effectiveBp(s, "p1", me)}）`)
}

console.log("=== 13. BS45-076：召喚条件・召喚時破壊・破壊耐性・手札耐性・青シンボル ===")
{
    const s = game("076a")
    put(s, "p2", COST4, 1)
    put(s, "p2", COST5, 1)
    s.players.p1.hand = ["BS45-076"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", "BS45-076"), "076: ライフ2以上で召喚できる")
    assert(!onField(s, "p2", COST4) && onField(s, "p2", COST5), "076: 召喚時にコスト4以下の相手スピリット1体を破壊")
}
{
    const s = game("076b")
    s.players.p1.life = 1
    s.players.p1.hand = ["BS45-076"]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes("BS45-076") && !onField(s, "p1", "BS45-076"), "076: ライフ1では召喚できない（召喚条件：自分のライフ2以上）")
}
{
    const s = game("076c")
    put(s, "p1", "BS45-076", 1)
    const opp = put(s, "p2", COST4, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ナミルネス", kinds: ["ultimate"] } })
    answerAll(s)
    assert(onField(s, "p1", "BS45-076"), "076: 相手の効果で破壊されない")
    resolveAction(s, "p1", null, { type: "destroy", count: 1, all: true, anySide: true, filter: { nameContains: "ナミルネス", kinds: ["ultimate"] } })
    answerAll(s)
    assert(!onField(s, "p1", "BS45-076"), "076: 自分の効果による破壊は防がない")
}
{
    const s = game("076d")
    put(s, "p1", "BS45-076", 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚以下
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.length === 4, "076: 手札4枚以下の間、手札は相手の効果を受けない")
    s.players.p1.hand.push(VANILLA) // 5枚
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.length === 4, "076: 手札5枚では相手の破棄を受ける")
}
{
    const s = game("076e")
    put(s, "p1", "BS45-076", 2) // Lv4
    assert(countSymbols(s.players.p1, ["blue"]) === 1, "076: 自分のメインステップに青シンボル1つ追加")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 0, "076: アタックステップでは追加されない")
}

console.log("=== 14. BS45-077：アタック時ドロー→破棄（コスト4以上でターンに1回回復）／相手アタックステップ全体BP+15000 ===")
{
    const s = game("077a", true)
    const me = put(s, "p1", "BS45-077", 1) // Lv3
    s.players.p1.hand = [COST4]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s) // 破棄するカードの選択（先頭＝コスト4）→再開
    assert(me.isRested !== true, "077: コスト4以上のカードを破棄したので回復する")
    assert(s.players.p1.trashCards.includes(COST4), "077: 破棄したカードはトラッシュへ")
    // 同じターン2回目は回復しない
    me.isRested = true
    s.players.p1.hand = [COST5]
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(me.isRested === true, "077: ターンに1回なので2回目は回復しない")
}
{
    const s = game("077b", true)
    const me = put(s, "p1", "BS45-077", 1)
    s.players.p1.hand = [VANILLA] // コスト1
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(me.isRested === true, "077: コスト3以下の破棄では回復しない")
}
{
    const s = game("077c")
    put(s, "p1", "BS45-077", 2) // Lv4
    const ally = put(s, "p1", VANILLA, 1)
    put(s, "p2", COST9_KOURIN, 1) // 《煌臨》を持つコスト9以上の相手スピリット
    s.phase = "attack"
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === 1000 + 15000, `077: 相手のアタックステップ、自分のスピリットすべてBP+15000（${effectiveBp(s, "p1", ally)}）`)
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === 1000, "077: 自分のアタックステップではBP+しない")
}
{
    // 《煌臨》を持たないコスト9では効かない
    const s = game("077d")
    put(s, "p1", "BS45-077", 2)
    const ally = put(s, "p1", VANILLA, 1)
    put(s, "p2", COST9, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === 1000, "077: 《煌臨》を持たない相手スピリットではBP+しない")
}

console.log("すべてのチェックに合格しました 🎉（part2000）")

