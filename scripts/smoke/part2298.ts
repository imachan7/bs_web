// smoke パート2298（BS50-080・081・BS51-080：手元のカードにも掛かる使用税・相手の効果による追加ターンだけを止める・地竜の手札とトラッシュの耐性・破壊で1枚ドロー）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    currentLevel,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardData, CardInstance, GameState, PlayerId } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { FROM_HAND, handCardUseTax, handCardUseTaxDenial, tegamotoUseFrom } from "../../shared/rules/handCardTax"
import { handCardImmuneFor } from "../../shared/rules/handImmunity"
import { isTrashCardProtected } from "../../shared/rules/level"
import { cardFamilies } from "../../shared/rules/keywordState"
import { canCombineBraveCount } from "../../shared/summon"
import { advanceTurnPlayer, extraTurnByOpponentEffectBlocked } from "../../server/src/logic/extraTurn"

setCardLookup(getCard)

const BRAVE_A = "BS50-080" // 神鎚メテオフォージ（青・神話ブレイヴ。手元の使用税）
const NEXUS_A = "BS50-081" // アヌビスの冥界神殿（赤・ネクサス。地竜の耐性と破壊ドロー）
const BRAVE_B = "BS51-080" // 天真槍・曙天（白・神話ブレイヴ。相手の効果による追加ターンを止める）
const GW_HEPH = "BS50-X13" // 創界神ヘファイストス（青・オリン・創界神ネクサス）
const ZOUHEI = "CB08-004" // キャッスルハードスマッシュ（赤・造兵・コスト3）
const CHIRYU = "BS01-002" // ロクケラトプス（赤・地竜・コスト1。手札・手元・トラッシュに置く地竜）

const T_OPP_BIG = "ZTEST2298-OPP-BIG" // BP8000の相手のスピリット（BP5000以下の戻し対象にならない）
CARD_DB.set(T_OPP_BIG, { ...base(T_OPP_BIG, "テスト相手BP8000", "spirit", ["purple"], 3), levels: [{ level: 1, cores: 0, bp: 8000 }], effects: [] } as unknown as CardData)
const T_IMMUNE = "ZTEST2298-HAND-IMMUNE" // 発生源の持ち主の手札は相手の効果を受けない（手札だけ守るスピリット）

function base(cardId: string, name: string, type: CardData["type"], colors: CardData["colors"], cost: number): CardData {
    return { cardId, name, type, colors, cost, reduction: colors, family: [], levels: [{ level: 1, cores: 0, bp: 1000 }], symbol: colors, flash: false, rarity: "X", limited: false, effect: "", effects: [] } as unknown as CardData
}
CARD_DB.set(T_IMMUNE, {
    ...base(T_IMMUNE, "テスト手札耐性", "spirit", ["red"], 1),
    levels: [{ level: 1, cores: 0, bp: 1000 }],
    effects: [{ id: "ZTEST2298-IMMUNE-e1", kind: "globalConstraint", levels: null, constraint: { type: "handImmuneForPid" } }],
} as unknown as CardData)

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => CHIRYU)
    s.players.p2.deck = Array.from({ length: 40 }, () => CHIRYU)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function attachBrave(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}
// p1 の攻撃で p1 が攻撃中のスピリット（attacker）を立てる。p2 は手札を使えるように空ける
function attackWith(s: GameState, attacker: CardInstance): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進む")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "攻撃を宣言する")
}

console.log("=== 0. 前提: カードの機械確認 ===")
{
    assert(getCard(BRAVE_A).name === "神鎚メテオフォージ" && getCard(BRAVE_A).braveKind === "saga", "BS50-080は神鎚メテオフォージ・saga")
    assert(getCard(NEXUS_A).name === "アヌビスの冥界神殿" && getCard(NEXUS_A).type === "nexus", "BS50-081はアヌビスの冥界神殿・ネクサス")
    assert(getCard(BRAVE_B).name === "天真槍・曙天" && getCard(BRAVE_B).braveKind === "saga", "BS51-080は天真槍・曙天・saga")
    assert(getCard(GW_HEPH).name === "創界神ヘファイストス" && getCard(GW_HEPH).nexusKind === "grandwalker", "BS50-X13は創界神ヘファイストス")
    assert(getCard(ZOUHEI).family.includes("造兵") && getCard(CHIRYU).family.includes("地竜"), "ZOUHEIは造兵・CHIRYUは地竜")
}

{
    // 0b. 合体条件：コスト4以上・オリンの創界神に合体できる。合体先の青1色ブレイヴの数には数えない（BS50-080-1）
    const s = game("a0-combine")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, "BS50-078")
    assert(canCombineBraveCount(s, "p1", gw, BRAVE_A), "0b: 青1色ブレイヴが付いたヘファイストスにも、BS50-080は合体できる（数えない）")
    const s2 = game("a0-combine-red")
    const gw2 = putGrandwalker(s2, "p1", GW_HEPH, 1)
    attachBrave(s2, "p1", gw2, "BS50-074")
    assert(!canCombineBraveCount(s2, "p1", gw2, BRAVE_A), "0b: 青以外のブレイヴが付いたヘファイストスには合体できない（合体数の上限で止まる）")
}

console.log("=== 1. 部品A：手元のカードにも掛かる使用税（BS50-080-e3） ===")
{
    // 1a. 動く：造兵のスピリットがアタック中・神域の創界神に合体中。手元（表向き・裏向き）も手札も1コスト
    const s = game("a-on")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, BRAVE_A)
    const atk = putSpirit(s, "p1", ZOUHEI, 1)
    s.players.p2.reserve = 1
    s.players.p2.tegamoto = [CHIRYU]
    s.players.p2.tegamotoFaceDown = [CHIRYU]
    s.players.p2.hand = [CHIRYU]
    attackWith(s, atk)
    assert(handCardUseTax(s, "p2", tegamotoUseFrom(false, CHIRYU), "normal").total === 1, "1a: 手元（表向き）の使用に1コストの税が掛かる")
    assert(handCardUseTax(s, "p2", tegamotoUseFrom(true, CHIRYU), "normal").total === 1, "1a: 手元（裏向き）の使用にも税が掛かる")
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").total === 1, "1a: 手札の使用にも税が掛かる（今までどおり）")
    // 税を払えるかの判定（手元の召喚・マジックが断る判定と同じ関数）。自分のターンでないため画面の一覧は見ない（下の注）
    assert(handCardUseTaxDenial(s, "p2", 1, tegamotoUseFrom(false, CHIRYU), "normal", 1)?.includes("リザーブ") === true, "1a: 手元の使用は、コスト1を払うとリザーブが税に足りないので断る")
    assert(handCardUseTaxDenial(s, "p2", 1, FROM_HAND, "normal", 1)?.includes("リザーブ") === true, "1a: 手札の使用も同じく断る")
    // 1b. 動かない：手元の税の判定は手札が効果を受けるかと別。リザーブが2あれば払える
    s.players.p2.reserve = 2
    assert(handCardUseTaxDenial(s, "p2", 1, tegamotoUseFrom(false, CHIRYU), "normal", 1) === null, "1b: リザーブ2なら手元の使用は断らない")
}
{
    // 1c. 動かない：造兵以外のスピリットがアタック中
    const s = game("a-not-zouhei")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, BRAVE_A)
    const atk = putSpirit(s, "p1", CHIRYU, 1)
    s.players.p2.tegamoto = [CHIRYU]
    attackWith(s, atk)
    assert(handCardUseTax(s, "p2", tegamotoUseFrom(false, CHIRYU), "normal").total === 0, "1c: 造兵以外のアタック中は手元に税が掛からない")
}
{
    // 1d. 動かない：アタックしていない（造兵がいるだけ）
    const s = game("a-no-attack")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, BRAVE_A)
    putSpirit(s, "p1", ZOUHEI, 1)
    s.players.p2.tegamoto = [CHIRYU]
    assert(handCardUseTax(s, "p2", tegamotoUseFrom(false, CHIRYU), "normal").total === 0, "1d: 自分のアタックステップでなければ掛からない")
}
{
    // 1e. 手札が相手の効果を受けないとき：手札は掛からず、手元には掛かる
    const s = game("a-hand-immune")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, BRAVE_A)
    const atk = putSpirit(s, "p1", ZOUHEI, 1)
    putSpirit(s, "p2", T_IMMUNE, 1)
    s.players.p2.tegamoto = [CHIRYU]
    s.players.p2.hand = [CHIRYU]
    attackWith(s, atk)
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").total === 0, "1e: 手札は効果を受けないので手札のカードに税は掛からない")
    assert(handCardUseTax(s, "p2", tegamotoUseFrom(false, CHIRYU), "normal").total === 1, "1e: 手元には掛かる（手札耐性は手元に効かない）")
}
{
    // 1f. 既存の PB18-U06 系（alsoTegamoto の無い税）は手元に掛からない
    const s = game("a-existing-no-tegamoto")
    const pb = putSpirit(s, "p1", "PB18-U06", 3) // グリッターティガ（alsoTegamoto の無い手札税）
    s.players.p2.tegamoto = [CHIRYU]
    s.players.p2.hand = [CHIRYU]
    attackWith(s, pb)
    assert(handCardUseTax(s, "p2", FROM_HAND, "normal").total > 0, "1f: 既存の手札税は手札には掛かる")
    assert(handCardUseTax(s, "p2", tegamotoUseFrom(false, CHIRYU), "normal").total === 0, "1f: 既存の手札税（alsoTegamoto なし）は手元に掛からない")
}

{
    // 1g. BS51-080-e1 と BS50-080-e2：合体スピリットのアタック時、BP5000以下の相手のスピリットを手札に戻し、ボイドからコア1個を合体スピリットに置く
    const s = game("d-attack-return")
    const host = putSpirit(s, "p1", "BS40-006", 1)
    attachBrave(s, "p1", host, BRAVE_B)
    const target = putSpirit(s, "p2", CHIRYU, 1)
    const coresBefore = host.cores
    const handBefore = s.players.p2.hand.length
    attackWith(s, host)
    assert(s.players.p2.hand.length === handBefore + 1 && !s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "1g: アタック時にBP5000以下の相手のスピリットを手札に戻す")
    assert(host.cores === coresBefore + 1, "1g: 戻すことで、ボイドからコア1個を合体スピリットに置く")
}
{
    // 1h. 戻す対象（BP5000以下）がいなければ発揮できない
    const s = game("d-attack-no-target")
    const host = putSpirit(s, "p1", "BS40-006", 1)
    attachBrave(s, "p1", host, BRAVE_B)
    putSpirit(s, "p2", T_OPP_BIG, 1)
    const coresBefore = host.cores
    attackWith(s, host)
    assert(host.cores === coresBefore, "1h: BP5000以下の相手のスピリットがいなければコアを置けない")
}
{
    // 1i. BS50-080-e2：スピリット合体中の自分のアタックステップは、合体スピリットを最高Lvとして扱う（それ以外は通常のLv）
    const s = game("d-levelas")
    const host = putSpirit(s, "p1", "BS40-006", 1)
    attachBrave(s, "p1", host, BRAVE_A)
    assert(currentLevel(host).level === 1, "1i: アタックステップの前は通常のLv1")
    attackWith(s, host)
    assert(currentLevel(host).level === getCard("BS40-006").levels.length, "1i: 自分のアタックステップの間は最高Lvとして扱う")
}

console.log("=== 2. 部品B：相手の効果による追加ターンだけを止める（BS51-080-e2） ===")
{
    const s = game("b-block")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, BRAVE_B)
    assert(extraTurnByOpponentEffectBlocked(s, "p2", { pid: "p2", kinds: ["spirit"] }), "2a: 相手（p2）のスピリットの効果による追加ターンは止まる（BS24-X01）")
    assert(extraTurnByOpponentEffectBlocked(s, "p2", { pid: "p2", kinds: ["grandwalker"] }), "2b: 相手の創界神の効果による追加ターンは止まる（BS46-X09）")
    assert(!extraTurnByOpponentEffectBlocked(s, "p2", { pid: "p2", kinds: [] }), "2c: 発生源の種類が無い（マジック等）追加ターンは止まらない")
    assert(!extraTurnByOpponentEffectBlocked(s, "p1", { pid: "p1", kinds: ["spirit"] }), "2d: 持ち主（p1）自身の効果による追加ターンは止まらない")
    assert(!extraTurnByOpponentEffectBlocked(s, "p2", { pid: "p1", kinds: ["spirit"] }), "2e: 効果を発揮した側と追加ターンを得る側が違う（効果の変更）ときは止まらない")
    s.players.p1.field.combinedBraves = []
    assert(!extraTurnByOpponentEffectBlocked(s, "p2", { pid: "p2", kinds: ["spirit"] }), "2f: 合体が外れると止まらない")
}
{
    // 2g. 追加ターンの消費：止まる追加ターンは飛ばし、普通のターンの交代に進む
    const s = game("b-advance-blocked")
    const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
    attachBrave(s, "p1", gw, BRAVE_B)
    // 通常の終了では p2 のターン（regular）の次は p1 になる。止まる追加ターン（p2）が消費されても同じ
    s.turnPlayer = "p2"
    s.extraTurns = [{ pid: "p2", by: { pid: "p2", kinds: ["spirit"] } }]
    advanceTurnPlayer(s)
    const next: string = String(s.turnPlayer)
    assert(next === "p1" && s.isExtraTurn !== true, "2g: 止まる追加ターンは行われず、普通の交代（p1）になる")
}
{
    // 2h. 追加ターンの消費：自分の効果の追加ターンは行われる
    const s = game("b-advance-own")
    s.turnPlayer = "p2"
    s.extraTurns = [{ pid: "p2", by: { pid: "p2", kinds: ["spirit"] } }]
    advanceTurnPlayer(s)
    assert(s.turnPlayer === "p2" && s.isExtraTurn === true, "2h: 持ち主の相手でなければ追加ターンは行われる")
}

console.log("=== 3. 地竜：手札・トラッシュの耐性と、破壊したときのドロー（BS50-081） ===")
{
    const s = game("c-immune")
    putNexus(s, "p1", NEXUS_A, 2)
    s.players.p1.hand = [CHIRYU, ZOUHEI]
    s.players.p1.trashCards = [CHIRYU, ZOUHEI]
    assert(handCardImmuneFor(s, "p1", CHIRYU, "spirit"), "3a: Lv2の神殿の下で、手札の地竜は相手の効果を受けない")
    assert(!handCardImmuneFor(s, "p1", ZOUHEI, "spirit"), "3b: 地竜でない手札は受けない")
    assert(isTrashCardProtected(CHIRYU, s, "p1", "p2", null), "3d: 相手の効果からは、トラッシュの地竜を動かせない")
    assert(!isTrashCardProtected(ZOUHEI, s, "p1", "p2", null), "3e: 地竜でないトラッシュのカードは動かせる")
    assert(!isTrashCardProtected(CHIRYU, s, "p1", "p1", null), "3f: 自分の効果ではトラッシュの地竜を動かせる")
}
{
    // 3g. Lv2：地竜のスピリットが相手のスピリットを破壊したら、任意で1枚ドロー
    const s = game("c-draw")
    putNexus(s, "p1", NEXUS_A, 2)
    const killer = putSpirit(s, "p1", CHIRYU, 1)
    const target = putSpirit(s, "p2", CHIRYU, 1)
    const before = s.players.p1.hand.length
    destroySpirit(s, "p2", target.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceInstanceId: killer.instanceId, sourceCardId: CHIRYU, sourceFamilies: ["地竜"] })
    assert(s.players.p1.hand.length === before + 1, "3g: 地竜のスピリットが相手のスピリットを破壊したら1枚引く（非対話では任意も引く）")
}
{
    // 3h. 地竜でないスピリットの破壊ではドローしない
    const s = game("c-no-draw")
    putNexus(s, "p1", NEXUS_A, 2)
    const killer = putSpirit(s, "p1", ZOUHEI, 1)
    const target = putSpirit(s, "p2", CHIRYU, 1)
    const before = s.players.p1.hand.length
    destroySpirit(s, "p2", target.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceInstanceId: killer.instanceId, sourceCardId: ZOUHEI, sourceFamilies: ["造兵"] })
    assert(s.players.p1.hand.length === before, "3h: 地竜でないスピリットが破壊しても引けない")
}
{
    // 3i. 系統：天渡を持つ（場所を問わない。BS50-081-e1）
    const s = game("c-tenndo")
    putNexus(s, "p1", NEXUS_A, 0)
    assert(cardFamilies(s, "p1", getCard(NEXUS_A)).includes("天渡"), "3i: 神殿は系統：天渡を持つ")
}
{
    // 3c. Lv1（コア0）でも手札耐性は効く（Lv1・Lv2 の欄）。Lv2 未満で破壊ドローは無い（3d）
    const s = game("c-lv1")
    putNexus(s, "p1", NEXUS_A, 0)
    s.players.p1.hand = [CHIRYU]
    assert(handCardImmuneFor(s, "p1", CHIRYU, "spirit"), "3c: Lv1（コア0）でも手札の地竜は耐性を持つ")
}

// 注：手元の召喚・マジックの画面の一覧（tegamotoUsageOptions）は、相手の手元の使用が自分のターンにしか出ないため、
// この場面では確かめていない（手札と同じ applyHandCardUseTax を通ることは型検査で保証される）。

console.log("=== 4. 手元のマジックを実際に使うときの使用税（BS50-080-e3。無効化を断った後も掛かる） ===")
{
    const MAGIC = "BS01-134" // バインディングソーン（緑・コスト2・フラッシュ：相手のスピリット1体を疲労させる）
    const SEAL = "SD02-014" // Lv2：マジックを無効にできる（コストなし）ネクサス
    assert(getCard(MAGIC).cost === 2 && getCard(MAGIC).type === "magic" && getCard(SEAL).type === "nexus", "MAGICはコスト2・SEALはネクサス")
    type Zone = "hand" | "tegamoto" | "tegamotoFaceDown"
    const use = (zone: Zone, reserve: number, attackerId: string, negate = false) => {
        const s = game(`d-${zone}-${reserve}-${attackerId}-${negate}`)
        const gw = putGrandwalker(s, "p1", GW_HEPH, 1)
        attachBrave(s, "p1", gw, BRAVE_A)
        if (negate) putNexus(s, "p1", SEAL, getCard(SEAL).levels[1]!.cores)
        const atk = putSpirit(s, "p1", attackerId, 1)
        const other = putSpirit(s, "p1", CHIRYU, 1)
        s.players.p2.hand = zone === "hand" ? [MAGIC] : []
        s.players.p2[zone] = [MAGIC]
        s.players.p2.reserve = reserve
        s.players.p2.trashCores = 0
        attackWith(s, atk)
        s.interactiveTargets = negate
        const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: other.instanceId, ...(zone === "tegamoto" ? { fromTegamoto: true as const } : zone === "tegamotoFaceDown" ? { fromTegamotoFaceDown: true as const } : {}) })
        return { s, err, paid: () => s.players.p2.trashCores }
    }
    for (const zone of ["hand", "tegamoto", "tegamotoFaceDown"] as const) {
        assert(use(zone, 2, ZOUHEI).err !== null, `4a ${zone}：リザーブ2（コストちょうど）では税が払えず使えない`)
        const ok = use(zone, 3, ZOUHEI)
        assert(ok.err === null && ok.paid() === 3 && ok.s.players.p2.reserve === 0, `4b ${zone}：コスト2と税1の3個を払って使える（実測 ${ok.err}・${ok.paid()}）`)
        const free = use(zone, 2, CHIRYU)
        assert(free.err === null && free.paid() === 2, `4c ${zone}：造兵以外のアタック中は2個だけ`)
        const n = use(zone, 3, ZOUHEI, true)
        assert(n.err === null && n.s.pendingChoice?.magicNegate !== undefined, `4d ${zone}：無効にするかを聞かれる`)
        assert(handleAction(n.s, "p1", { type: "resolveChoice", skip: true } as never) === null, `4d ${zone}：無効にしない`)
        for (let k = 0; k < 5 && n.s.pendingChoice; k++) {
            const pc = n.s.pendingChoice
            assert(handleAction(n.s, pc.pid, { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options?.[0] } : { targetInstanceId: pc.candidates[0] }) } as never) === null, `4d ${zone}：${pc.prompt}`)
        }
        assert(n.paid() === 3, `4d ${zone}：断った後も税1が掛かる（実測 ${n.paid()}）`)
    }
}

console.log("=== 5. BS50-081-e3：アルティメットの破壊・創界神アヌビスの効果による破壊でも引ける ===")
{
    const ANUBIS = "ZTEST2298-ANUBIS" // BS50-X10 が未収録なので、同じカード名の創界神ネクサスで代える
    CARD_DB.set(ANUBIS, { ...getCard("BS44-X07"), cardId: ANUBIS, name: "創界神アヌビス", effects: [] })
    const ULT = "BS24-X03"
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
    const drew = (killerId: string, kind: "spirit" | "nexus", ult: boolean): boolean => {
        const s = game(`e-${killerId}-${ult}`)
        putNexus(s, "p1", NEXUS_A, 2)
        const killer = kind === "nexus" ? putGrandwalker(s, "p1", killerId, 1) : putSpirit(s, "p1", killerId, 1)
        const t = createInstance(ult ? ULT : CHIRYU, s.turn, 1)
        ;(ult ? s.players.p2.field.ultimates : s.players.p2.field.spirits).push(t)
        refreshLevelAsOverrides(s)
        const before = s.players.p1.hand.length
        destroySpirit(s, "p2", t.instanceId, "destroy", { sourcePid: "p1", sourceType: kind, sourceInstanceId: killer.instanceId, sourceCardId: killerId, sourceFamilies: getCard(killerId).family })
        return s.players.p1.hand.length === before + 1
    }
    assert(drew(CHIRYU, "spirit", true), "5a: 地竜のスピリットがアルティメットを破壊しても引ける")
    assert(drew(ANUBIS, "nexus", false), "5b: 創界神アヌビスの効果で破壊しても引ける")
    assert(!drew(GW_HEPH, "nexus", false), "5c: ほかの創界神の効果では引けない")
}

console.log("すべてのチェックに合格しました 🎉（part2298）")
