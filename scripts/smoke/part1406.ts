// smoke パート1406（BS32-X05 妖戒大将カシャネコ・イクサ：付与形 magicAsGrant の検証・補修、
// 使ったカードの無償召喚、「スピリットの効果で」の条件。issue #1210）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { isMagicCard } from "../../shared/rules/magicAs"

const X05 = "BS32-X05" // 妖戒大将カシャネコ・イクサ（黄・コスト5・主君/妖戒）
const KEUKEN = "BS32-037" // けうけげん（黄・コスト1・妖戒）
const NUE = "BS32-044" // 妖戒獣ヌエ（黄・コスト6・家臣/妖戒）
const YUKIGIRL = "BS32-040" // 雪ガール（自前 magicAs）
const BOKUBOKU = "BS32-042" // 琵琶剣士ぼくぼく（自前 magicAs・BP-4000して0破壊）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス
const YELLOW_MAGIC = "BS16-081" // マジック・オブ・オズ（黄マジック・フラッシュ）
const ANTEATER = "BS10-012" // アントイーター（相手のスピリットの効果で破壊されたとき）
const TEST_MAGIC_IMMUNE = "TEST-BS32-X05-MAGIC-IMMUNE"
const TEST_SPIRIT_IMMUNE = "TEST-BS32-X05-SPIRIT-IMMUNE"
const TEST_DESTROY_MAGIC = "TEST-BS32-X05-DESTROY-MAGIC"

console.log("=== 前提: カード定義確認 ===")
{
    assert(getCard(X05).name === "妖戒大将カシャネコ・イクサ" && getCard(X05).type === "spirit" && getCard(X05).cost === 5, "X05確認")
    assert(getCard(KEUKEN).name === "けうけげん" && getCard(KEUKEN).family.includes("妖戒"), "037確認")
    assert(getCard(NUE).name === "妖戒獣ヌエ" && getCard(NUE).family.includes("妖戒"), "044確認")
    assert(getCard(ANTEATER).effects.some((e) => e.kind === "fieldEvent" && e.byOpponentSpiritEffectOnly === true), "アントイーターは相手のスピリットの効果で破壊されたときを持つ")
    const baseSpirit = getCard(VANILLA)
    for (const [id, against] of [[TEST_MAGIC_IMMUNE, "magic"], [TEST_SPIRIT_IMMUNE, "spirit"]] as const) {
        CARD_DB.set(id, {
            ...baseSpirit,
            cardId: id,
            name: `${against}耐性スピリット`,
            levels: [{ level: 1, cores: 1, bp: 2000 }],
            effects: [{
                id: `${id}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent", against: [against] },
            }],
        })
    }
    const baseMagic = getCard(YELLOW_MAGIC)
    CARD_DB.set(TEST_DESTROY_MAGIC, {
        ...baseMagic,
        cardId: TEST_DESTROY_MAGIC,
        name: "テスト破壊マジック",
        cost: 1,
        reduction: [],
        flash: true,
        effects: [{ id: `${TEST_DESTROY_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
    })
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

function enterAttackAndAttack(s: GameState, attackerId: string): void {
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
}

function answerYesNo(s: GameState, accept: boolean): void {
    const c = s.pendingChoice
    assert(c !== null && c.kind === "option", `任意選択待ちが出ている（実際=${c?.kind}）`)
    if (!c) return
    if (accept) {
        const yes = c.options?.find((o) => o !== "いいえ" && !o.includes("しない")) ?? c.options![0]!
        assert(act(s, c.pid, { type: "resolveChoice", option: yes }) === null, "任意YES")
    } else {
        const no = c.options?.find((o) => o === "いいえ" || o.includes("しない"))
        assert(act(s, c.pid, no !== undefined ? { type: "resolveChoice", option: no } : { type: "resolveChoice" }) === null, "任意NO")
    }
}

function hasCantAttackBlock(s: GameState, inst: CardInstance): boolean {
    return s.timedEffects.some(
        (r) => r.target.kind === "instance" && r.target.instanceId === inst.instanceId && r.content.some((c) => c.type === "cantAttack" || c.type === "cantBlock"),
    )
}

console.log("=== A1. 付与はお互いのアタックステップのみ（メインでは使用も数えも働かない） ===")
{
    const s = game("x05-a1", true)
    put(s, "p1", X05, 1)
    s.players.p1.hand = [KEUKEN]
    // メインステップ：マジックカードとして扱わない
    assert(!isMagicCard(getCard(KEUKEN), "hand", s, "p1"), "メインでは手札の妖戒はマジックカードではない")
    assert(!isMagicCard(getCard(KEUKEN), "trash", s, "p1"), "メインではトラッシュの妖戒もマジックカードではない")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "メインではマジックとして使えない")
    // アタックステップ：マジックカードとして扱う（デッキ・トラッシュでも）
    s.phase = "attack"
    assert(isMagicCard(getCard(KEUKEN), "hand", s, "p1"), "アタックステップでは手札の妖戒はマジックカード")
    assert(isMagicCard(getCard(KEUKEN), "trash", s, "p1"), "アタックステップではトラッシュの妖戒もマジックカード（Q5474）")
    assert(isMagicCard(getCard(KEUKEN), "deck", s, "p1"), "アタックステップではデッキの妖戒もマジックカード（Q5474）")
    // 相手のアタックステップでも有効
    s.turnPlayer = "p2"
    assert(isMagicCard(getCard(KEUKEN), "hand", s, "p1"), "相手のアタックステップでも付与は有効")
}

console.log("=== A. アタックステップで付与フラッシュを使い、相手スピリットがアタック/ブロック不可になる ===")
{
    const s = game("x05-a-cast", true)
    const x05 = put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    const target2 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KEUKEN]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげんをマジックとして使用")
    assert(s.pendingChoice?.kind === "target", "対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(hasCantAttackBlock(s, target), "指定された相手スピリットはこのターンアタック/ブロック不可")
    assert(!hasCantAttackBlock(s, target2), "指定されなかった相手スピリットには付かない（1体だけ）")
    assert(s.players.p1.trashCards.includes(KEUKEN), "使ったカードはトラッシュへ（X05-2不発：Lv1）")
}

console.log("=== A3. X05が2体いてもフラッシュ効果は1回だけ ===")
{
    const s = game("x05-a3", true)
    const x05a = put(s, "p1", X05, 1)
    put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    const target2 = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KEUKEN]
    enterAttackAndAttack(s, x05a.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげんをマジックとして使用")
    assert(s.pendingChoice?.kind === "target", "対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(s.pendingChoice === null, "2回目の対象選択は出ない（効果は1回だけ）")
    assert(hasCantAttackBlock(s, target) && !hasCantAttackBlock(s, target2), "1体だけに付く")
}

console.log("=== A4. アルティメット指定不可、スピリット/マジック両耐性で指定不可（Q5475） ===")
{
    const s = game("x05-a4", true)
    const x05 = put(s, "p1", X05, 1)
    const ult = put(s, "p2", ULTIMATE, 1)
    const mImm = put(s, "p2", TEST_MAGIC_IMMUNE, 1)
    const sImm = put(s, "p2", TEST_SPIRIT_IMMUNE, 1)
    const normal = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1) // 候補が2体以上になるよう通常スピリットをもう1体
    s.players.p1.hand = [KEUKEN]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげんをマジックとして使用")
    assert(s.pendingChoice?.kind === "target", "対象選択が出る")
    const cand = s.pendingChoice?.candidates ?? []
    assert(!cand.includes(ult.instanceId), "アルティメットは指定できない")
    assert(!cand.includes(mImm.instanceId), "マジック効果耐性は指定できない")
    assert(!cand.includes(sImm.instanceId), "スピリット効果耐性は指定できない")
    assert(cand.includes(normal.instanceId), "通常のスピリットは指定できる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: normal.instanceId }) === null, "対象を選択")
    assert(hasCantAttackBlock(s, normal), "指定されたスピリットに付く")
}

console.log("=== A2. コスト支払いでX05のコアが減って消滅しても、使った時点の効果で解決する ===")
{
    const s = game("x05-a2", true)
    const x05 = put(s, "p1", X05, 1) // Lv1・1コア
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [NUE] // コスト6・黄軽減4、X05の黄シンボルで実質5
    s.players.p1.reserve = 4 // 不足1をX05のコアで払う
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, paySources: [{ instanceId: x05.instanceId, count: 1 }] }) === null, "ヌエをマジックとして使用（X05のコアで支払い）")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === x05.instanceId), "X05はコア0で消滅している")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    }
    assert(hasCantAttackBlock(s, target), "X05消滅後も付与フラッシュは解決する")
}

console.log("=== B. X05-2：自分のアタックステップ・ソウルコア・スピリットをマジックとして使ったら無償召喚 ===")
{
    const s = game("x05-b1", true)
    const x05 = put(s, "p1", X05, 3) // Lv2
    putSoulCoreOn(s, "p1", x05)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KEUKEN]
    s.players.p1.trashCards = [KEUKEN, VANILLA] // 同名が既にトラッシュにある（取り違えは並びで検出する）
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげんをマジックとして使用")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    }
    answerYesNo(s, true)
    // 維持コアの選択が出たら既定で答える
    let safety = 10
    while (s.pendingChoice && safety-- > 0) {
        const c = s.pendingChoice
        if (c.kind === "option") assert(act(s, c.pid, { type: "resolveChoice", option: c.options![0]! }) === null, "選択肢に回答")
        else if (c.kind === "target") assert(act(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "対象に回答")
        else break
    }
    const summoned = s.players.p1.field.spirits.filter((x) => x.cardId === KEUKEN)
    assert(summoned.length === 1, `使ったけうけげんが召喚された（実際=${summoned.length}体）`)
    assert(summoned[0]!.cores >= 1, "維持コアが置かれている")
    assert(s.players.p1.trashCards.length === 2 && s.players.p1.trashCards[0] === KEUKEN && s.players.p1.trashCards[1] === VANILLA, "元からトラッシュにあった同名は元の位置に残る（使ったカードだけが召喚される）")
}

console.log("=== B2. 辞退したら通常どおりトラッシュへ、二重配置なし ===")
{
    const s = game("x05-b2", true)
    const x05 = put(s, "p1", X05, 3)
    putSoulCoreOn(s, "p1", x05)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KEUKEN]
    const totalBefore = s.players.p1.hand.length + s.players.p1.trashCards.length + s.players.p1.field.spirits.length
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげんをマジックとして使用")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    }
    answerYesNo(s, false)
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === KEUKEN), "召喚されない")
    assert(s.players.p1.trashCards.filter((id) => id === KEUKEN).length === 1, "トラッシュに1枚だけ")
    const totalAfter = s.players.p1.hand.length + s.players.p1.trashCards.length + s.players.p1.field.spirits.length
    assert(totalAfter === totalBefore, "カード総数が変わらない")
}

console.log("=== B3. 通常マジックでは発揮しない／雪ガールの自前形でも発揮する ===")
{
    // 通常マジック
    const s = game("x05-b3-normal", true)
    const x05 = put(s, "p1", X05, 3)
    putSoulCoreOn(s, "p1", x05)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YELLOW_MAGIC]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "通常マジック使用")
    let safety = 10
    while (s.pendingChoice?.kind === "target" && safety-- > 0) {
        act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! })
    }
    assert(s.pendingChoice === null, "通常マジックではX05-2の任意選択が出ない")
    assert(s.players.p1.trashCards.includes(YELLOW_MAGIC), "通常マジックはトラッシュへ")
}
{
    // 雪ガール（自前 magicAs）でも発揮する。付与フラッシュとの重なり（A7）は未確定のため、
    // ここでは召喚されることだけを見る（対象選択は出た順に答える）
    const s = game("x05-b3-yuki", true)
    const x05 = put(s, "p1", X05, 3)
    putSoulCoreOn(s, "p1", x05)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YUKIGIRL]
    s.players.p1.life = 5 // 雪ガールの自前効果はライフ2以下条件なので不発
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "雪ガールをマジックとして使用")
    let safety = 20
    while (s.pendingChoice && safety-- > 0) {
        const c = s.pendingChoice
        if (c.kind === "target") act(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! })
        else if (c.kind === "option") {
            const yes = c.options?.find((o) => o !== "いいえ" && !o.includes("しない")) ?? c.options![0]!
            act(s, c.pid, { type: "resolveChoice", option: yes })
        } else break
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === YUKIGIRL), "雪ガールが無償召喚された")
}

console.log("=== B3/B4. 条件を1つ外すと発揮しない（Lv1／ソウルコア無し／相手のアタックステップ） ===")
{
    // Lv1（X05-2はLv2-4）
    const s = game("x05-b-lv1", true)
    const x05 = put(s, "p1", X05, 1)
    putSoulCoreOn(s, "p1", x05)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KEUKEN]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげん使用")
    if (s.pendingChoice?.kind === "target") act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId })
    assert(s.pendingChoice === null, "Lv1ではX05-2は発揮しない")
    assert(s.players.p1.trashCards.includes(KEUKEN), "トラッシュへ")
}
{
    // ソウルコアがX05に無い
    const s = game("x05-b-nosoul", true)
    const x05 = put(s, "p1", X05, 3)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KEUKEN]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "けうけげん使用")
    if (s.pendingChoice?.kind === "target") act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId })
    assert(s.pendingChoice === null, "ソウルコアが無ければX05-2は発揮しない")
    assert(s.players.p1.trashCards.includes(KEUKEN), "トラッシュへ")
}

console.log("=== C. ぼくぼくの効果で破壊すると「相手のスピリットの効果で破壊されたとき」が反応する ===")
{
    const s = game("x05-c-boku", true)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", ANTEATER, 1)
    const victim = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [BOKUBOKU]
    enterAttackAndAttack(s, atk.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼくをマジックとして使用")
    assert(s.pendingChoice?.kind === "target", "対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: victim.instanceId }) === null, "被害スピリットを選択")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "被害スピリットは破壊された")
    assert(s.log.some((l) => l.includes("アントイーター")), "アントイーターの「相手のスピリットの効果で破壊されたとき」が反応した")
}
{
    // 通常マジックの破壊では反応しない
    const s = game("x05-c-normal", true)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", ANTEATER, 1)
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TEST_DESTROY_MAGIC]
    enterAttackAndAttack(s, atk.instanceId)
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "通常の破壊マジック使用")
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: victim.instanceId }) === null, "被害スピリットを選択")
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "被害スピリットは破壊された")
    assert(!s.log.some((l) => l.includes("アントイーター") && l.includes("効果")), "通常マジックではアントイーターは反応しない")
}

console.log("すべてのチェックに合格しました 🎉（part1406）")
