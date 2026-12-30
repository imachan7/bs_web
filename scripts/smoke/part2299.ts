// smoke パート2299（BS50-X06・BS51-X06・BS51-081 と、オープンの部品：BS50-X06-e1/e2、BS51-X06-e1/e2、BS51-081-e2/e3・合体条件）
// 読みの表：docs/design/BS50_PLAN_gw.md（BS50-X06）・BS51_PLAN_gw.md（BS51-081）・BS51_PLAN_basic.md（BS51-X06）。期待値は効果文から書いた。
import { act, assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { braveCombineCandidates } from "../../shared/summon"
import { countSymbols } from "../../shared/rules/symbols"

const X06 = "BS50-X06" // 蒼造炉神ヴァルカン・ゴレム（青・化神・造兵・コスト7）
const AZ = "BS51-X06" // 蒼白造兵アゼツライト・ゴレム（青・天渡・造兵・コスト6）
const HAMMER = "BS51-081" // 神変形ハンマー・アームズ（青・神話・霊装・造兵・ブレイヴ）
const SAGA_A = "BS50-078" // 神変形アックス・アームズ（青・神話ブレイヴ・コスト3。攻撃時の効果を持たないので、オープンの数だけを見る）
const SMITH = "BS51-074" // ブラックオニキス・ゴレム（青・造兵・コスト5）
const HEPH = "BS50-X13" // 創界神ヘファイストス（青1色）
const GW_BLUE = "BS45-X09" // 創界神セト（青1色。ヘファイストスではない）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色）
const PIPE = "BS14-085" // 賛美するパイプオルガン（デッキ破棄耐性を持つネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・効果なし）
const BIG = "BS03-009" // 火吹きメルト（赤・スピリット・コスト5・効果なし）
const EARTH_BIG = "BS21-008" // ガルノタウルス（赤・地竜・コスト6）
const OPEN_MAGIC = "BS03-142" // 自分のデッキ上5枚オープンするマジック（青）
const ONSUM_A = "BS01-007" // ハンマドレイク（赤・コスト2・召喚時効果あり）
const ONSUM_B = "BS01-011" // ドラグサウルス（赤・コスト3・召喚時効果あり）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X06).name === "蒼造炉神ヴァルカン・ゴレム" && getCard(X06).type === "spirit" && getCard(X06).cost === 7, "X06は蒼造炉神ヴァルカン（スピリット・コスト7）")
    assert(getCard(X06).family.includes("造兵") && getCard(X06).colors.join() === "blue", "X06は青の造兵")
    assert(getCard(AZ).name === "蒼白造兵アゼツライト・ゴレム" && getCard(AZ).type === "spirit" && getCard(AZ).family.includes("造兵"), "AZは造兵のスピリット")
    assert(getCard(HAMMER).name === "神変形ハンマー・アームズ" && getCard(HAMMER).type === "brave" && getCard(HAMMER).braveKind === "saga", "HAMMERは神話ブレイヴ")
    assert(getCard(HAMMER).colors.join() === "blue" && getCard(HAMMER).cost === 4 && getCard(HAMMER).family.includes("造兵"), "HAMMERは青のコスト4・造兵")
    assert(getCard(SAGA_A).braveKind === "saga" && getCard(SAGA_A).colors.join() === "blue", "SAGA_Aは青の神話ブレイヴ")
    assert(getCard(SMITH).name === "ブラックオニキス・ゴレム" && getCard(SMITH).type === "spirit" && getCard(SMITH).cost === 5 && getCard(SMITH).family.includes("造兵"), "SMITHは造兵のコスト5")
    assert(getCard(HEPH).name === "創界神ヘファイストス" && getCard(HEPH).nexusKind === "grandwalker" && getCard(HEPH).colors.join() === "blue", "HEPHは青の創界神ヘファイストス")
    assert(getCard(GW_BLUE).nexusKind === "grandwalker" && getCard(GW_BLUE).colors.join() === "blue" && getCard(GW_BLUE).name !== "創界神ヘファイストス", "GW_BLUEは青の別の創界神")
    assert(getCard(GW_RED).nexusKind === "grandwalker" && getCard(GW_RED).colors.join() === "red", "GW_REDは赤の創界神")
    assert(getCard(PIPE).name === "賛美するパイプオルガン" && getCard(PIPE).type === "nexus", "PIPEはネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(BIG).name === "火吹きメルト" && getCard(BIG).cost === 5 && getCard(BIG).type === "spirit", "BIGはコスト5のスピリット")
    assert(getCard(EARTH_BIG).cost === 6 && getCard(EARTH_BIG).type === "spirit", "EARTH_BIGはコスト6のスピリット")
    assert(getCard(OPEN_MAGIC).type === "magic", "OPEN_MAGICはマジック")
    assert(getCard(ONSUM_A).name === "ハンマドレイク" && getCard(ONSUM_A).cost === 2 && getCard(ONSUM_A).colors.join() === "red", "ONSUM_Aは赤のコスト2")
    assert(getCard(ONSUM_B).name === "ドラグサウルス" && getCard(ONSUM_B).cost === 3 && getCard(ONSUM_B).colors.join() === "red", "ONSUM_Bは赤のコスト3")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = true // 選択は PendingChoice で止め、答えて再開させる
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

// 相手のデッキの上から並べたカード（残りは VANILLA。全体は30枚のまま）
function setDeck(s: GameState, pid: PlayerId, top: string[]) {
    s.players[pid].deck = [...top, ...Array.from({ length: 30 - top.length }, () => BIG)]
}

// 直前のターンに場に出たことにする（アタックできるように）
function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 合体（合体先の braveRefs と combinedBraves の両方を書く。part2284 と同じ形）
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, cardId: string) {
    const br = createInstance(cardId, s.turn, 0)
    br.braveCombined = true
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}

// アタック宣言 → p2 がパスして効果の解決へ進める
function attackAndPass(s: GameState, attacker: ReturnType<typeof createInstance>) {
    s.phase = "attack"
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    // 払う確認など選択待ちが出ているときは、先に答えてから p2 がパスする（runAll で答える）
    if (s.pendingChoice === null) assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
}

// 払う・使うの確認は承認、任意の確認（「〜できる」）も承認。対象の選択は、コスト合計の上限（budget）に収まる先頭の候補を選び、収まらなければ選ばない
function acceptAns(s: GameState, pc: NonNullable<GameState["pendingChoice"]>): Parameters<typeof handleAction>[2] {
    if (pc.confirm === true) return { type: "resolveChoice", option: pc.options![0]! }
    if (pc.kind === "target" && pc.candidates !== undefined) {
        // 選べるものが無くなれば、ここで選び終える（断る）
        const budget = pc.counter
        for (const id of pc.candidates) {
            if ((pc.selectedIds ?? []).includes(id)) continue // 選んだものをもう一度押すと外れるので、選んだものは押さない
            const inst = [...s.players.p1.field.spirits, ...s.players.p2.field.spirits].find((c) => c.instanceId === id)
            const cost = inst ? getCard(inst.cardId).cost : 0
            if (budget === undefined || budget.current + cost <= budget.max) return { type: "resolveChoice", instanceId: id }
        }
        return { type: "resolveChoice" }
    }
    if (pc.orderPick !== undefined) return { type: "resolveChoice", order: pc.orderPick.keys }
    if (pc.options !== undefined && pc.options.length > 0) return { type: "resolveChoice", option: pc.options[0]! }
    if (pc.cardIndices !== undefined && pc.cardIndices.length > 0) return { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }
    return { type: "resolveChoice" }
}

// 確認は断る（declineAction が走る）。それ以外は acceptAns と同じ
function declineAns(s: GameState, pc: NonNullable<GameState["pendingChoice"]>): Parameters<typeof handleAction>[2] {
    if (pc.confirm === true) return { type: "resolveChoice" }
    return acceptAns(s, pc)
}

// 選択待ちを答えで最後まで進める。seen は答える前の選択を見る
function runAll(s: GameState, answer: typeof acceptAns, seen?: (pc: NonNullable<GameState["pendingChoice"]>) => void, max = 20) {
    let n = 0
    while (s.pendingChoice && n < max) {
        n++
        const pc = s.pendingChoice
        seen?.(pc)
        const err = handleAction(s, pc.pid, answer(s, pc))
        assert(err === null, `選択への答え: ${err}`)
    }
}

const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])

console.log("=== 1. BS50-X06-e1 青の創界神のコアで払うと、神話ブレイヴの数だけ多くオープンする（Q8152 は別。読みの表 X06-2） ===")
{
    // 1a: 青の創界神（コア2）＋神話ブレイヴ1つ → 上2枚をオープン。スピリットの VANILLA の分だけ青シンボル+1。マジックは増えない
    const s = game("2299-1a")
    const x = putSpirit(s, "p1", X06, 1)
    combine(s, "p1", x, SAGA_A)
    const h = putGw(s, "p1", HEPH, 2)
    setDeck(s, "p2", [VANILLA, OPEN_MAGIC])
    const before = countSymbols(s.players.p1, ["blue"])
    let during = -1
    let sawConfirm = false
    attackAndPass(s, x)
    runAll(s, acceptAns, (pc) => {
        if (pc.confirm === true) sawConfirm = true
        else if (during < 0) during = countSymbols(s.players.p1, ["blue"])
    })
    assert(sawConfirm, "1a: 払う確認が出る")
    assert(during - before === 1, `1a: オープンしたスピリット1枚ぶん青シンボル+1（実測 ${during - before}）`)
    assert(s.players.p2.deck.length === 30, "1a: オープンした2枚はデッキに戻り、枚数は変わらない")
    const [top, bottom] = [s.players.p2.deck[0]!, s.players.p2.deck[29]!]
    assert(top !== bottom && [top, bottom].every((c) => c === VANILLA || c === OPEN_MAGIC), "1a: 2枚のうち1枚は上、もう1枚は下に戻る")
    assert(h.cores === 0 && x.cores === 3, `1a: 払った2コアは X06 に置かれる（HEPH ${h.cores}・X06 ${x.cores}）`)
}
{
    // 1b: 断ると1枚だけ（神話ブレイヴがあっても）。1枚の並びは元のまま。コアは払わない
    const s = game("2299-1b")
    const x = putSpirit(s, "p1", X06, 1)
    combine(s, "p1", x, SAGA_A)
    const h = putGw(s, "p1", HEPH, 2)
    setDeck(s, "p2", [OPEN_MAGIC, VANILLA])
    const orig = [...s.players.p2.deck]
    attackAndPass(s, x)
    runAll(s, declineAns)
    assert(sameOrder(s.players.p2.deck, orig), "1b: 断ると1枚だけ開き、上に戻す（並びは変わらない）")
    assert(h.cores === 2, "1b: 断ったのでコアは払わない")
}
{
    // 1c: 赤の創界神のコアでは払えない（払う確認が出ず、1枚だけ）
    const s = game("2299-1c")
    const x = putSpirit(s, "p1", X06, 1)
    putGw(s, "p1", GW_RED, 2)
    setDeck(s, "p2", [VANILLA, OPEN_MAGIC])
    const orig = [...s.players.p2.deck]
    let sawConfirm = false
    attackAndPass(s, x)
    runAll(s, acceptAns, (pc) => {
        if (pc.confirm === true) sawConfirm = true
    })
    assert(!sawConfirm, "1c: 赤の創界神のコアでは払う確認が出ない")
    assert(sameOrder(s.players.p2.deck, orig), "1c: 1枚だけ開いて上に戻す")
}

console.log("=== 2. BS50-X06-e2 Lv2 以上のアタック時、コスト合計10までの相手のスピリットを破壊する（アルティメットは含まない） ===")
{
    // 2a: Lv2（コア3）。相手のスピリットは合計12（1＋5＋6）。合計10を超えるように全部は破壊されない
    const s = game("2299-2a")
    const x = putSpirit(s, "p1", X06, 3)
    setDeck(s, "p2", [OPEN_MAGIC])
    const v = putSpirit(s, "p2", VANILLA, 1)
    const b = putSpirit(s, "p2", BIG, 1)
    const e = putSpirit(s, "p2", EARTH_BIG, 1)
    const costsBefore = [v, b, e].map((c) => getCard(c.cardId).cost)
    attackAndPass(s, x)
    runAll(s, acceptAns)
    const left = s.players.p2.field.spirits.map((c) => getCard(c.cardId).cost)
    const killed = costsBefore.reduce((a, c) => a + c, 0) - left.reduce((a, c) => a + c, 0)
    assert(killed > 0 && killed <= 10, `2a: 破壊したスピリットのコア合計は10以下（実測 ${killed}）`)
    assert(left.length < 3, "2a: 何体かは破壊される")
}
{
    // 2b: Lv1 では破壊しない
    const s = game("2299-2b")
    const x = putSpirit(s, "p1", X06, 1)
    setDeck(s, "p2", [OPEN_MAGIC])
    putSpirit(s, "p2", VANILLA, 1)
    attackAndPass(s, x)
    runAll(s, acceptAns)
    assert(s.players.p2.field.spirits.length === 1, "2b: Lv1のアタック時には相手のスピリットを破壊しない")
}

console.log("=== 3. BS51-X06-e1 自分の造兵のスピリットがアタックすると、相手のデッキを2枚オープン（スピリット／アルティメットがあればライフ-1） ===")
{
    // 3a: AZ 自身がアタック。オープンの中にスピリット → ライフ-1、2枚ともデッキの下へ
    const s = game("2299-3a")
    const az = putSpirit(s, "p1", AZ, 1)
    s.players.p2.life = 5
    setDeck(s, "p2", [VANILLA, OPEN_MAGIC])
    attackAndPass(s, az)
    runAll(s, acceptAns)
    assert(s.players.p2.life === 4, `3a: スピリットがあればライフ-1（実測 ${s.players.p2.life}）`)
    assert(s.players.p2.deck.length === 30 && [s.players.p2.deck[28], s.players.p2.deck[29]].sort().join() === [VANILLA, OPEN_MAGIC].sort().join(), "3a: オープンした2枚は下へ戻る")
}
{
    // 3b: オープンの中にスピリットもアルティメットも無い → 減らない
    const s = game("2299-3b")
    const az = putSpirit(s, "p1", AZ, 1)
    s.players.p2.life = 5
    setDeck(s, "p2", [OPEN_MAGIC, OPEN_MAGIC])
    attackAndPass(s, az)
    runAll(s, acceptAns)
    assert(s.players.p2.life === 5, "3b: スピリットもアルティメットも無ければライフは減らない")
}
{
    // 3c: 造兵でないスピリットのアタックでは起きない
    const s = game("2299-3c")
    putSpirit(s, "p1", AZ, 1)
    s.players.p2.life = 5
    setDeck(s, "p2", [VANILLA, VANILLA])
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const orig = [...s.players.p2.deck]
    attackAndPass(s, atk)
    runAll(s, acceptAns)
    assert(s.players.p2.life === 5 && sameOrder(s.players.p2.deck, orig), "3c: 造兵でないスピリットのアタックでは、オープンもライフ減少も起きない")
}
{
    // 3d: 別の造兵（BS51-074）がアタック → 起きる。AZ が2つあっても1回だけ
    const s = game("2299-3d")
    const az1 = putSpirit(s, "p1", AZ, 1)
    putSpirit(s, "p1", AZ, 1)
    const smith = putSpirit(s, "p1", SMITH, 1)
    s.players.p2.life = 5
    setDeck(s, "p2", [VANILLA, OPEN_MAGIC])
    attackAndPass(s, smith)
    runAll(s, acceptAns)
    assert(s.players.p2.life === 4, `3d: 別の造兵のアタックでもライフ-1・AZ が2つでも1回だけ（実測 ${s.players.p2.life}）`)
    void az1
}

console.log("=== 4. BS51-X06-e2 Lv2 の X06 がいると、造兵のスピリットの効果でオープンされたカードはデッキに戻らず、トラッシュへ置かれる（Q8152） ===")
{
    // 4a: AZ Lv2（コア2）。自分の X06（造兵）がアタックし、相手のデッキを1枚オープン → トラッシュへ
    const s = game("2299-4a")
    putSpirit(s, "p1", AZ, 2)
    const x = putSpirit(s, "p1", X06, 1)
    setDeck(s, "p2", [VANILLA])
    attackAndPass(s, x)
    runAll(s, declineAns)
    assert(s.players.p2.trashCards.length === 1 && s.players.p2.trashCards[0] === VANILLA, `4a: オープンされたカードは相手のトラッシュへ（実測 ${s.players.p2.trashCards.join()}）`)
    assert(s.players.p2.deck.length === 29, "4a: デッキに戻っていない（1枚減る）")
}
{
    // 4b: AZ が Lv1（コア1）ならトラッシュへ行かず、デッキに戻る
    const s = game("2299-4b")
    putSpirit(s, "p1", AZ, 1)
    const x = putSpirit(s, "p1", X06, 1)
    setDeck(s, "p2", [VANILLA])
    attackAndPass(s, x)
    runAll(s, declineAns)
    assert(s.players.p2.trashCards.length === 0 && s.players.p2.deck.length === 30, "4b: Lv1 ではデッキに戻る（トラッシュは空）")
}
{
    // 4c: 相手の賛美するパイプオルガン（デッキ破棄耐性のあるネクサス）がいても、オープンのトラッシュ行きは変わらない
    const s = game("2299-4c")
    putSpirit(s, "p1", AZ, 2)
    const x = putSpirit(s, "p1", X06, 1)
    s.players.p2.field.nexuses.push(createInstance(PIPE, s.turn - 1, 0))
    refreshLevelAsOverrides(s)
    setDeck(s, "p2", [VANILLA])
    attackAndPass(s, x)
    runAll(s, declineAns)
    assert(s.players.p2.trashCards.length === 1, "4c: 破棄耐性のカードがいてもトラッシュへ行く（Q8152。デッキ破棄の耐性は見ない）")
}

console.log("=== 5. BS51-081-e2 合体した造兵のスピリットの効果で相手のデッキをオープンすると、コスト合計以下の相手のスピリットを任意で1体破壊 ===")
{
    // 5a: X06（造兵）にハンマーを合体。X06 のアタックで BIG（コスト5）をオープン → VANILLA（コスト1）だけ破壊できる。EARTH_BIG（コスト6）は不可
    const s = game("2299-5a")
    const x = putSpirit(s, "p1", X06, 1)
    combine(s, "p1", x, HAMMER)
    setDeck(s, "p2", [BIG])
    const v = putSpirit(s, "p2", VANILLA, 1)
    const e = putSpirit(s, "p2", EARTH_BIG, 1)
    let recorded: { deckLen: number; hasBig: boolean } | undefined
    attackAndPass(s, x)
    runAll(s, acceptAns, (pc) => {
        if (pc.prompt.includes("神変形ハンマー・アームズ") && recorded === undefined) {
            // 対象が1枚なので選択は出ない。使うかの確認が、オープンしたカードをデッキに戻した後に来る
            recorded = { deckLen: s.players.p2.deck.length, hasBig: s.players.p2.deck.includes(BIG) }
        }
    })
    assert(recorded !== undefined && recorded.hasBig && recorded.deckLen === 30, "5a: 破壊するかを聞く時点で、オープンした BIG はデッキに戻っている")
    assert(!s.players.p2.field.spirits.some((c) => c.instanceId === v.instanceId), "5a: コスト1のVANILLAは破壊される")
    assert(s.players.p2.field.spirits.some((c) => c.instanceId === e.instanceId), "5a: コスト6のEARTH_BIGは合計5を超えるので選べない・破壊されない")
}
{
    // 5b: 別のスピリット（AZ）の効果でオープンしても起きない（ハンマーの付いた X06 の効果ではない）
    const s = game("2299-5b")
    const x = putSpirit(s, "p1", X06, 1)
    combine(s, "p1", x, HAMMER)
    const az = putSpirit(s, "p1", AZ, 1)
    s.players.p2.life = 5
    setDeck(s, "p2", [BIG, OPEN_MAGIC])
    const v = putSpirit(s, "p2", VANILLA, 1)
    attackAndPass(s, az)
    runAll(s, acceptAns)
    assert(s.players.p2.field.spirits.some((c) => c.instanceId === v.instanceId), "5b: AZ の効果のオープンでは、ハンマーの破壊は起きない")
}

console.log("=== 6. BS51-081-e3 創界神ヘファイストスと合体し、フラッシュでコア2個をボイドに置いて『召喚時』効果を持つ相手のスピリットを破壊（1ターン1回） ===")
{
    // 6a: コア2個を支払い、召喚時効果を持つ ONSUM_A を破壊
    const s = game("2299-6a")
    const h = putGw(s, "p1", HEPH, 2)
    const hammer = combine(s, "p1", h, HAMMER)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    attackAndPass(s, atk)
    const onsum = putSpirit(s, "p2", ONSUM_A, 1)
    assert(act(s, "p1", { type: "activateAbility", instanceId: hammer.instanceId, effectId: "BS51-081-e3" } as never) === null, "6a: フラッシュで起動できる")
    runAll(s, acceptAns)
    assert(!s.players.p2.field.spirits.some((c) => c.instanceId === onsum.instanceId), "6a: 召喚時効果を持つ相手のスピリットを破壊")
    assert(h.cores === 0, "6a: 払った2コアは支払い先（ボイド）へ")
}
{
    // 6b: 召喚時効果の無い VANILLA しかいなければ、起動できず払わない
    const s = game("2299-6b")
    const h = putGw(s, "p1", HEPH, 2)
    const hammer = combine(s, "p1", h, HAMMER)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    attackAndPass(s, atk)
    const v = putSpirit(s, "p2", VANILLA, 1)
    const err = act(s, "p1", { type: "activateAbility", instanceId: hammer.instanceId, effectId: "BS51-081-e3" } as never)
    if (err === null) runAll(s, acceptAns)
    assert(s.players.p2.field.spirits.some((c) => c.instanceId === v.instanceId), "6b: 召喚時効果の無いスピリットは選べず、破壊されない")
    assert(h.cores === 2, `6b: 対象が無ければ払わない（コア ${h.cores}）`)
}
{
    // 6c: 2つ合体していても1ターンに1回（Q20715）。2回目は断られる
    const s = game("2299-6c")
    const h = putGw(s, "p1", HEPH, 4)
    const hammer1 = combine(s, "p1", h, HAMMER)
    combine(s, "p1", h, HAMMER)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    attackAndPass(s, atk)
    const a = putSpirit(s, "p2", ONSUM_A, 1)
    const b = putSpirit(s, "p2", ONSUM_B, 1)
    assert(act(s, "p1", { type: "activateAbility", instanceId: hammer1.instanceId, effectId: "BS51-081-e3" } as never) === null, "6c: 1回目は起動できる")
    runAll(s, acceptAns)
    assert(!s.players.p2.field.spirits.some((c) => c.instanceId === a.instanceId), "6c: 1回目で ONSUM_A を破壊")
    const err2 = act(s, "p1", { type: "activateAbility", instanceId: hammer1.instanceId, effectId: "BS51-081-e3" } as never)
    assert(err2 !== null, "6c: 同じターンの2回目は断られる")
    assert(s.players.p2.field.spirits.some((c) => c.instanceId === b.instanceId), "6c: 2回目は ONSUM_B に届かない")
}

console.log("=== 7. BS51-081 合体条件：造兵のコスト4以上のスピリット／創界神ヘファイストスにだけ合体できる ===")
{
    const s = game("2299-7")
    const x = putSpirit(s, "p1", X06, 1)
    const smith = putSpirit(s, "p1", SMITH, 1)
    const plain = putSpirit(s, "p1", VANILLA, 1)
    const h = putGw(s, "p1", HEPH, 2)
    const other = putGw(s, "p1", GW_BLUE, 2)
    const cands = braveCombineCandidates(s, "p1", HAMMER)
    assert(cands.includes(x.instanceId), "7: 造兵のコスト7のスピリット（X06）に合体できる")
    assert(cands.includes(smith.instanceId), "7: 造兵のコスト5のスピリット（BS51-074）に合体できる")
    assert(cands.includes(h.instanceId), "7: 創界神ヘファイストスに合体できる")
    assert(!cands.includes(plain.instanceId), "7: 造兵でないスピリットには合体できない")
    assert(!cands.includes(other.instanceId), "7: ほかの創界神（セト）には合体できない")
}

console.log("=== 8. BS51-081-e1 創界神ヘファイストスの合体可能なブレイヴ数に数えない（ほかのブレイヴと合わせて2つ合体できる） ===")
{
    const s = game("2299-8")
    const h = putGw(s, "p1", HEPH, 2)
    combine(s, "p1", h, SAGA_A)
    assert(braveCombineCandidates(s, "p1", HAMMER).includes(h.instanceId), "8a: 別の神話ブレイヴが合体していても、ハンマーは合体できる")
    const s2 = game("2299-8b")
    const h2 = putGw(s2, "p1", HEPH, 2)
    combine(s2, "p1", h2, HAMMER)
    assert(braveCombineCandidates(s2, "p1", SAGA_A).includes(h2.instanceId), "8b: ハンマーが合体していても、別の神話ブレイヴが合体できる")
    combine(s2, "p1", h2, SAGA_A)
    assert(!braveCombineCandidates(s2, "p1", SAGA_A).includes(h2.instanceId), "8c: 数えるブレイヴが1つ合体していれば、数えるブレイヴはもう合体できない")
}

console.log("すべてのチェックに合格しました 🎉（part2299）")
