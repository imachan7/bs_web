// smoke パート2150（BSC35 u14：F3435-24・F3435-25・F3435-27、BSC35-XXA01 マスカレード・P19-20 仮面ライダーゼロワン フライングファルコン）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { flushBounces, returnSpiritToDeckBottom, returnSpiritToHand, returnSpiritToTegamoto } from "../../server/src/logic/bounce"
import { instColors, instHasColor } from "../../shared/rules/level"
import { countSymbols, instanceSymbolCount, ownFieldOnlySymbolColor, ownSymbolColorCount } from "../../shared/rules/symbols"

const MASQUERADE = "BSC35-XXA01" // マスカレード（黄・スピリット・コスト10・星麗/詩姫/衣装・Lv1:1/11000 Lv2:3/14000 Lv3:5/17000）
const ZERO_ONE = "P19-20" // 仮面ライダーゼロワン フライングファルコン（緑・スピリット・コスト3・軽減緑1・仮面・Lv1:1/3000 Lv2:4/6000）
const LIZA = "BSC31-007" // ［学園制服］ライザ・ダイノーブ（黄・スピリット・コスト4・詩姫/制服/衣装）
const RED1 = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜・バニラ）
const MERAT = "BS01-006" // メラット（赤・スピリット・コスト2・軽減赤2）
const GREEN0 = "BS01-050" // ビートビートル（緑・スピリット・コスト0・殻虫・バニラ）
const KUUGA = "CB04-002" // 仮面ライダークウガ グローイングフォーム（赤・スピリット・コスト3・仮面）
const CANNON = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・合体条件コスト3以上）
const SHEEP_MODE = "BS37-047" // グロリアス・シープ -機人モード-（alsoOnReturnByOpponent:"handOrDeck" の回帰確認）
const SHEEP = "BS35-X04" // 未の十二神皇グロリアス・シープ

console.log("=== 前提: カードの機械確認 ===")
{
    const m = getCard(MASQUERADE)
    assert(m.name === "マスカレード" && m.type === "spirit" && m.cost === 10 && m.colors.includes("yellow"), "MASQUERADE はマスカレード（黄・コスト10）")
    assert(m.family.includes("星麗") && m.family.includes("衣装"), "MASQUERADE は系統：星麗・衣装")
    const z = getCard(ZERO_ONE)
    assert(z.name === "仮面ライダーゼロワン フライングファルコン" && z.type === "spirit" && z.cost === 3 && z.colors.includes("green"), "ZERO_ONE は仮面ライダーゼロワン フライングファルコン（緑・コスト3）")
    assert(z.family.includes("仮面") && z.reduction.length === 1 && z.reduction[0] === "green", "ZERO_ONE は系統：仮面・軽減緑1")
    const l = getCard(LIZA)
    assert(l.type === "spirit" && l.family.includes("衣装") && !l.family.includes("星麗") && l.cost === 4, "LIZA は衣装のみ持ちコスト4")
    assert(getCard(RED1).type === "spirit" && getCard(RED1).family.includes("地竜") && !getCard(RED1).family.includes("衣装"), "RED1 は赤・地竜（衣装なし）")
    assert(getCard(MERAT).type === "spirit" && getCard(MERAT).cost === 2 && getCard(MERAT).reduction.length === 2, "MERAT はコスト2・軽減赤2")
    assert(getCard(GREEN0).type === "spirit" && getCard(GREEN0).colors.includes("green") && !getCard(GREEN0).family.includes("仮面"), "GREEN0 は緑・非仮面")
    assert(getCard(KUUGA).type === "spirit" && getCard(KUUGA).family.includes("仮面"), "KUUGA は仮面持ち")
    assert(getCard(CANNON).type === "brave", "CANNON はブレイヴ")
    assert(getCard(SHEEP_MODE).name === "グロリアス・シープ -機人モード-", "SHEEP_MODE は BS37-047")
    assert(getCard(SHEEP).name === "未の十二神皇グロリアス・シープ", "SHEEP は BS35-X04")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].excludedCards = []
        s.players[pid].deck = Array.from({ length: 20 }, () => RED1)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 本ブランチでは他単位の「星麗」カードが未収録のため、検証対象個体に「星麗」を付与する
function addSeirei(inst: CardInstance): void {
    const c = getCard(inst.cardId)
    inst.asSpiritThisTurn = { cost: c.cost, family: [...c.family, "星麗"], levels: c.levels }
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): string | null {
    return handleAction(s, pid, action)
}

console.log("=== 1. BSC35-XXA01-e1: トラッシュにあるこのカードは一切の効果を受けない（Q12446） ===")
{
    const s = game("e1-trash-immunity")
    s.turnPlayer = "p1"
    s.players.p1.trashCards.push(MASQUERADE)
    const src = putSpirit(s, "p1", RED1, 1)
    resolveAction(s, "p1", src, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p1.trashCards.includes(MASQUERADE) && !s.players.p1.hand.includes(MASQUERADE), "1a: 自分の効果でもトラッシュのマスカレードは手札に戻らない")

    // 対照：通常のスピリットカードは手札に戻る
    const s2 = game("e1-trash-control")
    s2.turnPlayer = "p1"
    s2.players.p1.trashCards.push(LIZA)
    const src2 = putSpirit(s2, "p1", RED1, 1)
    resolveAction(s2, "p1", src2, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(!s2.players.p1.trashCards.includes(LIZA) && s2.players.p1.hand.includes(LIZA), "1b: 対照：通常のスピリットカードはトラッシュから手札に戻る")
}

console.log("=== 2. F3435-24（BSC35-XXA01-e2）：相手の効果で離れる全行き先（破壊・消滅・デッキ下・手元・除外）で召喚＋手札戻し ===")
{
    // 2a: 相手の効果による破壊（合体ブレイヴ・コアの扱いも確認）
    const s = game("f24-destroy")
    const liza = putSpirit(s, "p1", LIZA, 3)
    const brave = createInstance(CANNON, s.turn, 0)
    liza.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players.p1.field.combinedBraves.push(brave)
    addSeirei(liza)
    s.players.p1.hand = [MASQUERADE]
    const opp = putSpirit(s, "p2", RED1, 1)
    const resBefore = s.players.p1.reserve
    const trashCoresBefore = s.players.p1.trashCores
    resolveAction(s, "p2", opp, { type: "destroy", count: 1, filter: { nameContains: "ライザ" } })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "2a: 相手の効果破壊でマスカレードが手札から無償召喚される")
    assert(s.players.p1.hand.includes(LIZA) && !s.players.p1.trashCards.includes(LIZA), "2a: 破壊待機だったライザの行き先が手札に変わる")
    assert(s.players.p1.trashCores === trashCoresBefore, "2a: 手札戻しなのでコアはトラッシュに行かない")
    // ライザの3コアのうち1個は分離して場に残ったブレイヴに、2個はリザーブに戻り、マスカレード召喚維持コア1個を消費するので +1
    assert(s.players.p1.reserve === resBefore + 1, `2a: コアは通常の手札戻しと同じくリザーブへ戻り維持コア1を消費（期待 ${resBefore + 1}, 実際 ${s.players.p1.reserve}）`)
    assert(!s.players.p1.field.combinedBraves.some((b) => b.instanceId === brave.instanceId), "2a: 合体していたブレイヴは分離される")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CANNON && x.cores === 1), "2a: 分離したブレイヴは通常の手札戻しと同じくスピリット状態で場に残る")

    // 2b: 相手の効果による消滅
    const s2 = game("f24-vanish")
    const liza2 = putSpirit(s2, "p1", LIZA, 1)
    addSeirei(liza2)
    s2.players.p1.hand = [MASQUERADE]
    const opp2 = putSpirit(s2, "p2", RED1, 1)
    resolveAction(s2, "p2", opp2, { type: "removeCores", side: "opponent", from: ["field"], target: "one", count: 1, to: "reserve", filter: { nameContains: "ライザ" } })
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "2b: 相手の効果消滅でマスカレードが召喚される")
    assert(s2.players.p1.hand.includes(LIZA) && !s2.players.p1.trashCards.includes(LIZA), "2b: 消滅待機だったライザが手札に戻る")

    // 2c: 相手の効果によるデッキの下戻し
    const s3 = game("f24-deckBottom")
    const liza3 = putSpirit(s3, "p1", LIZA, 1)
    addSeirei(liza3)
    s3.players.p1.hand = [MASQUERADE]
    const opp3 = putSpirit(s3, "p2", RED1, 1)
    s3.currentEffectSource = { pid: "p2", type: "spirit", cardId: opp3.cardId, instanceId: opp3.instanceId }
    returnSpiritToDeckBottom(s3, "p1", liza3, "相手効果")
    delete s3.currentEffectSource
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "2c: 相手のデッキ下戻しでマスカレードが召喚される")
    assert(s3.players.p1.hand.includes(LIZA) && !s3.players.p1.deck.includes(LIZA), "2c: デッキ下ではなく手札に戻る")

    // 2d: 相手の効果による手元送り（F3435-24 新規対象）
    const s4 = game("f24-tegamoto")
    const liza4 = putSpirit(s4, "p1", LIZA, 1)
    addSeirei(liza4)
    s4.players.p1.hand = [MASQUERADE]
    const opp4 = putSpirit(s4, "p2", RED1, 1)
    s4.currentEffectSource = { pid: "p2", type: "spirit", cardId: opp4.cardId, instanceId: opp4.instanceId }
    returnSpiritToTegamoto(s4, "p1", liza4, "相手効果")
    delete s4.currentEffectSource
    assert(s4.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "2d: 相手の手元送りでマスカレードが召喚される")
    assert(s4.players.p1.hand.includes(LIZA) && !s4.players.p1.tegamoto.includes(LIZA), "2d: 手元ではなく手札に戻る")

    // 2e: 相手の効果による除外（F3435-24 新規対象）
    const s5 = game("f24-excluded")
    const liza5 = putSpirit(s5, "p1", LIZA, 1)
    addSeirei(liza5)
    s5.players.p1.hand = [MASQUERADE]
    const opp5 = putSpirit(s5, "p2", RED1, 1)
    liza5.waiting = { kind: "return", event: liza5.instanceId, to: "excluded", byOpponent: true, sourcePid: "p2", sourceType: "spirit", sourceCardId: opp5.cardId, sourceInstanceId: opp5.instanceId }
    flushBounces(s5)
    assert(s5.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "2e: 相手の除外でマスカレードが召喚される")
    assert(s5.players.p1.hand.includes(LIZA) && !s5.players.p1.excludedCards.includes(LIZA), "2e: 除外ではなく手札に戻る")
}

console.log("=== 3. F3435-24（対話）：2体同時離脱で1体選択・任意の召喚を断った場面 ===")
{
    // 3a: 2体が同時に相手の効果で破壊 → 召喚を承諾 → 手札に戻す1体を選ぶ
    const s = game("f24-multi-interactive", true)
    const lizaA = putSpirit(s, "p1", LIZA, 1)
    const lizaB = putSpirit(s, "p1", LIZA, 1)
    addSeirei(lizaA)
    addSeirei(lizaB)
    s.players.p1.hand = [MASQUERADE]
    const opp = putSpirit(s, "p2", RED1, 1)
    resolveAction(s, "p2", opp, { type: "destroy", count: 2, filter: { nameContains: "ライザ" } })
    let sawSummonAsk = false
    let sawReturnPick = false
    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.prompt.includes("召喚")) sawSummonAsk = true
        if (pc.prompt.includes("手札に戻す")) {
            sawReturnPick = true
            assert(pc.candidates.length === 2, `3a: 同時に離れる2体が選択肢に出る（実際 ${pc.candidates.length}）`)
        }
        const err = act(s, pc.pid, {
            type: "resolveChoice",
            ...(pc.options && pc.options.length > 0 ? { option: pc.options[0] } : {}),
            ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
        })
        assert(err === null, `3a: 選択に答えられる（${pc.prompt} / ${err}）`)
    }
    assert(sawSummonAsk, "3a: 召喚確認が出た")
    assert(sawReturnPick, "3a: 2体同時離脱で手札に戻す1体の選択が出た")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "3a: マスカレードが召喚された")
    assert(s.players.p1.hand.filter((c) => c === LIZA).length === 1, "3a: 選んだ1体だけ手札に戻った")
    assert(s.players.p1.trashCards.filter((c) => c === LIZA).length === 1, "3a: 選ばれなかった1体はトラッシュへ")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === lizaA.instanceId || x.instanceId === lizaB.instanceId), "3a: 2体とも場から離れた")

    // 3b: 任意召喚を断る → マスカレードは手札に残り、ライザはトラッシュへ
    const s2 = game("f24-decline", true)
    const lizaD = putSpirit(s2, "p1", LIZA, 1)
    addSeirei(lizaD)
    s2.players.p1.hand = [MASQUERADE]
    const opp2 = putSpirit(s2, "p2", RED1, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { nameContains: "ライザ" } })
    assert(s2.pendingChoice !== null, "3b: 召喚確認が出る")
    const pc = s2.pendingChoice!
    assert(pc.optional === true, "3b: 任意の選択待ち（断れる）")
    const err2 = act(s2, pc.pid, { type: "resolveChoice" })
    assert(err2 === null, `3b: 断れる（${err2}）`)
    assert(s2.pendingChoice === null, "3b: 断った後は選択待ちが残らない")
    assert(s2.players.p1.hand.includes(MASQUERADE) && !s2.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "3b: マスカレードは手札に残る")
    assert(s2.players.p1.trashCards.includes(LIZA) && !s2.players.p1.hand.includes(LIZA), "3b: ライザは元の行き先（トラッシュ）へ")
}

console.log("=== 4. F3435-24：動かない場面（自分の効果・バトル破壊・片側系統のみ・同名マスカレード・BS37-047 の手元/除外） ===")
{
    // 4a: 自分の効果で破壊 → 発揮しない
    const s1 = game("f24-own-effect")
    s1.turnPlayer = "p1"
    const liza1 = putSpirit(s1, "p1", LIZA, 1)
    addSeirei(liza1)
    s1.players.p1.hand = [MASQUERADE]
    destroySpirit(s1, "p1", liza1.instanceId, "destroy")
    assert(s1.players.p1.hand.includes(MASQUERADE) && !s1.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "4a: 自分の効果破壊では召喚されない")

    // 4b: 2条件の片方のみ（衣装だけ・星麗なし）→ 発揮しない
    const s2 = game("f24-only-ishou")
    putSpirit(s2, "p1", LIZA, 1)
    s2.players.p1.hand = [MASQUERADE]
    const opp2 = putSpirit(s2, "p2", RED1, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { nameContains: "ライザ" } })
    assert(s2.players.p1.hand.includes(MASQUERADE) && !s2.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "4b: 系統「衣装」のみ（星麗なし）では召喚されない")

    // 4c: 2条件の片方のみ（星麗だけ・衣装なし）→ 発揮しない
    const s3 = game("f24-only-seirei")
    const redSeirei = putSpirit(s3, "p1", RED1, 1)
    addSeirei(redSeirei)
    s3.players.p1.hand = [MASQUERADE]
    const opp3 = putSpirit(s3, "p2", RED1, 1)
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 1, filter: { nameContains: "ロクケラトプス" } })
    assert(s3.players.p1.hand.includes(MASQUERADE) && !s3.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "4c: 系統「星麗」のみ（衣装なし）では召喚されない")

    // 4d: カード名が「マスカレード」のスピリットが離れる → 発揮しない
    const s4 = game("f24-same-name")
    putSpirit(s4, "p1", MASQUERADE, 1)
    s4.players.p1.hand = [MASQUERADE]
    const opp4 = putSpirit(s4, "p2", RED1, 1)
    resolveAction(s4, "p2", opp4, { type: "destroy", count: 1, filter: { nameContains: "マスカレード" } })
    assert(s4.players.p1.hand.includes(MASQUERADE) && !s4.players.p1.field.spirits.some((x) => x.cardId === MASQUERADE), "4d: 「マスカレード」自身の離脱では召喚されない")

    // 4e: BS37-047（alsoOnReturnByOpponent:"handOrDeck"）は手元・除外では発揮しない
    const s5 = game("f24-bs37-tegamoto")
    const sheep = putSpirit(s5, "p1", SHEEP, 1)
    s5.players.p1.hand = [SHEEP_MODE]
    const opp5 = putSpirit(s5, "p2", RED1, 1)
    s5.currentEffectSource = { pid: "p2", type: "spirit", cardId: opp5.cardId, instanceId: opp5.instanceId }
    returnSpiritToTegamoto(s5, "p1", sheep, "相手効果")
    delete s5.currentEffectSource
    assert(s5.players.p1.hand.includes(SHEEP_MODE) && !s5.players.p1.field.spirits.some((x) => x.cardId === SHEEP_MODE), "4e: BS37-047（handOrDeck）は手元送りでは召喚されない")

    const s6 = game("f24-bs37-excluded")
    const sheep2 = putSpirit(s6, "p1", SHEEP, 1)
    s6.players.p1.hand = [SHEEP_MODE]
    const opp6 = putSpirit(s6, "p2", RED1, 1)
    sheep2.waiting = { kind: "return", event: sheep2.instanceId, to: "excluded", byOpponent: true, sourcePid: "p2", sourceType: "spirit", sourceCardId: opp6.cardId, sourceInstanceId: opp6.instanceId }
    flushBounces(s6)
    assert(s6.players.p1.hand.includes(SHEEP_MODE) && !s6.players.p1.field.spirits.some((x) => x.cardId === SHEEP_MODE), "4e: BS37-047（handOrDeck）は除外では召喚されない")
}

console.log("=== 5. F3435-25（BSC35-XXA01-e3）：自身効果召喚ターン Lv2-3 ブロック時ただちにアタックステップ終了（Q12448） ===")
{
    // 5a: 動く場面：e2 で召喚したターンに Lv2 でブロック → BP17000 に負けず即アタックステップ終了・ターン交代・バトル終了時予約も消える
    const s = game("f25-immediate-end")
    s.turn = 4
    s.turnPlayer = "p2"
    s.phase = "attack"
    const liza5a = putSpirit(s, "p1", LIZA, 1)
    addSeirei(liza5a)
    s.players.p1.hand = [MASQUERADE]
    const attacker = putSpirit(s, "p2", MASQUERADE, 5) // Lv3 BP17000
    resolveAction(s, "p2", attacker, { type: "destroy", count: 1, filter: { nameContains: "ライザ" } })
    const summonedMasq = s.players.p1.field.spirits.find((x) => x.cardId === MASQUERADE)
    assert(summonedMasq !== undefined, "5a: 前提：e2 でマスカレードが召喚された")
    assert(summonedMasq!.summonedBy === MASQUERADE && summonedMasq!.summonedTurn === 4, "5a: 前提：summonedBy と summonedTurn が記録されている")
    // Lv2（コア3）に上げてブロック
    summonedMasq!.cores = 3
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p2.hand.length
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "5a: 相手がアタック宣言")
    // バトル終了時に p2 が1枚引く予約を入れて、ただちに終了で消えることを確かめる
    ;(s.battleEndActions ??= []).push({ ownerPid: "p2", action: { type: "draw", count: 1 } })
    assert(act(s, "p1", { type: "pass" }) === null, "5a: ブロック前フラッシュをパス(p1)")
    assert(act(s, "p2", { type: "pass" }) === null, "5a: ブロック前フラッシュをパス(p2)")
    assert(act(s, "p1", { type: "block", instanceId: summonedMasq!.instanceId }) === null, "5a: マスカレード Lv2 でブロック宣言")
    assert(s.battle === null, "5a: バトルがただちに終了している（ブロック後フラッシュも BP 比べも無し）")
    assert((s.turnPlayer as PlayerId) === "p1" && s.turn === 5, `5a: アタックステップ終了でターンが p1 へ移った（turn=${s.turn}, turnPlayer=${s.turnPlayer}）`)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === summonedMasq!.instanceId), "5a: BP 比べをしていないので Lv2(14000) が Lv3(17000) に破壊されない")
    assert(s.players.p2.hand.length === handBefore, "5a: バトル終了時の予約効果（1ドロー）も発揮しない")

    // 5b: 動かない場面（片側条件：自身効果で召喚されたが、次のターン）
    const s2 = game("f25-next-turn")
    s2.turn = 4
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    const m2 = putSpirit(s2, "p1", MASQUERADE, 3)
    m2.summonedBy = MASQUERADE
    m2.summonedTurn = 2 // 過去のターン
    const att2 = putSpirit(s2, "p2", RED1, 1)
    assert(act(s2, "p2", { type: "attack", instanceId: att2.instanceId }) === null, "5b: アタック宣言")
    assert(act(s2, "p1", { type: "pass" }) === null, "5b: パス(p1)")
    assert(act(s2, "p2", { type: "pass" }) === null, "5b: パス(p2)")
    assert(act(s2, "p1", { type: "block", instanceId: m2.instanceId }) === null, "5b: ブロック宣言")
    assert(s2.battle !== null && s2.turnPlayer === "p2", "5b: 召喚ターンでないとただちに終了しない（ブロック後フラッシュへ進む）")

    // 5c: 動かない場面（片側条件：このターン召喚されたが、自身の効果ではない）
    const s3 = game("f25-not-by-self")
    s3.turn = 4
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    const m3 = putSpirit(s3, "p1", MASQUERADE, 3)
    m3.summonedTurn = 4 // summonedBy なし（通常召喚）
    const att3 = putSpirit(s3, "p2", RED1, 1)
    assert(act(s3, "p2", { type: "attack", instanceId: att3.instanceId }) === null, "5c: アタック宣言")
    assert(act(s3, "p1", { type: "pass" }) === null, "5c: パス(p1)")
    assert(act(s3, "p2", { type: "pass" }) === null, "5c: パス(p2)")
    assert(act(s3, "p1", { type: "block", instanceId: m3.instanceId }) === null, "5c: ブロック宣言")
    assert(s3.battle !== null && s3.turnPlayer === "p2", "5c: 通常召喚ではただちに終了しない")

    // 5d: 動かない場面（Lv1）
    const s4 = game("f25-lv1")
    s4.turn = 4
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    const m4 = putSpirit(s4, "p1", MASQUERADE, 1)
    m4.summonedBy = MASQUERADE
    m4.summonedTurn = 4
    const att4 = putSpirit(s4, "p2", RED1, 1)
    assert(act(s4, "p2", { type: "attack", instanceId: att4.instanceId }) === null, "5d: アタック宣言")
    assert(act(s4, "p1", { type: "pass" }) === null, "5d: パス(p1)")
    assert(act(s4, "p2", { type: "pass" }) === null, "5d: パス(p2)")
    assert(act(s4, "p1", { type: "block", instanceId: m4.instanceId }) === null, "5d: ブロック宣言")
    assert(s4.battle !== null && s4.turnPlayer === "p2", "5d: Lv1 ではただちに終了しない")

    // 5e: 手札に戻って通常召喚し直すと記録が消える
    const s5 = game("f25-bounce-resummon")
    s5.turn = 4
    s5.turnPlayer = "p1"
    s5.phase = "main"
    s5.players.p1.reserve = 15
    const m5 = putSpirit(s5, "p1", MASQUERADE, 3)
    m5.summonedBy = MASQUERADE
    m5.summonedTurn = 4
    returnSpiritToHand(s5, "p1", m5)
    assert(s5.players.p1.hand.includes(MASQUERADE), "5e: 手札に戻った")
    assert(act(s5, "p1", { type: "summon", handIndex: 0 }) === null, "5e: 同ターンに通常召喚し直す")
    const m5New = s5.players.p1.field.spirits.find((x) => x.cardId === MASQUERADE)
    assert(m5New !== undefined && m5New.summonedBy !== MASQUERADE, "5e: 手札に戻って出し直すと summonedBy の自身効果記録が消える")
}

console.log("=== 6. F3435-27（P19-20-e1a / e1b）：シンボルと軽減シンボルのみ6色扱い・色は緑1色のまま（Q18137） ===")
{
    // 6a: e1a（reductionAlsoColor）：手札の P19-20 の緑軽減を赤シンボルで満たせる
    const s1 = game("f27-reduction-also-color")
    s1.turnPlayer = "p1"
    putSpirit(s1, "p1", RED1, 1)
    assert(effectiveCost(s1, "p1", getCard(ZERO_ONE)) === 2, `6a: 赤シンボル1つで P19-20（コスト3・軽減緑1）がコスト2になる（実際 ${effectiveCost(s1, "p1", getCard(ZERO_ONE))}）`)

    // 6b: e1b（colorAs symbolOnly:true）：場では緑1色のまま、シンボルだけ6色として扱う
    const s2 = game("f27-symbol-only")
    s2.turnPlayer = "p1"
    const p19 = putSpirit(s2, "p1", ZERO_ONE, 1)
    assert(instColors(p19).length === 1 && instColors(p19)[0] === "green", `6b: スピリットの扱われる色は緑1色のみ（実際 ${instColors(p19).join(",")}）`)
    assert(instHasColor(p19, "green") && !instHasColor(p19, "red") && !instHasColor(p19, "blue"), "6b: 赤・青のスピリットとしては扱われない")
    // 赤のスピリットを対象にする相手効果では選ばれない
    const opp = putSpirit(s2, "p2", RED1, 1)
    resolveAction(s2, "p2", opp, { type: "destroy", count: 1, filter: { color: "red" } })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === p19.instanceId), "6b: 「赤のスピリットを破壊」の対象にならない")
    // シンボル数は1のまま、6色すべてのシンボル数カウントで1になる
    assert(instanceSymbolCount(p19) === 1, `6b: シンボル数は増えず1のまま（実際 ${instanceSymbolCount(p19)}）`)
    for (const c of ["red", "purple", "green", "white", "yellow", "blue"] as const) {
        assert(countSymbols(s2.players.p1, [c]) === 1, `6b: ${c}シンボルとして1つ数えられる`)
    }
    // 軽減で1つのシンボルを2色・2個分として重ねて数えない（赤2軽減のメラットは1軽減のみ）
    assert(effectiveCost(s2, "p1", getCard(MERAT)) === 1, `6b: 1つのシンボルで赤2軽減を重ねて満たさない（コスト2→1、実際 ${effectiveCost(s2, "p1", getCard(MERAT))}）`)
    // 自分のフィールドのシンボルの色数：P19-20 単体では1色（6色にならない）
    assert(ownSymbolColorCount(s2.players.p1) === 1, `6b: 単体でのシンボル色数は1（6にならない。実際 ${ownSymbolColorCount(s2.players.p1)}）`)
    // 緑スピリットを1体足すと2色（緑＋他色）になる
    putSpirit(s2, "p1", GREEN0, 1)
    assert(ownSymbolColorCount(s2.players.p1) === 2, `6b: 緑シンボル1つと合わせてシンボル色数は2（実際 ${ownSymbolColorCount(s2.players.p1)}）`)
    // 緑シンボルのみ判定は false（赤/紫/白/黄/青でもあるため）
    assert(!ownFieldOnlySymbolColor(s2, "p1", "green"), "6b: 緑シンボルのみ条件（ownFieldOnlySymbolColor）は false")
}

console.log("=== 7. P19-20-e2a / e2b（召喚時コアブースト）・P19-20-e3（Lv2 アタック時 3コストで回復） ===")
{
    // 7a: 召喚時：ボイド→トラッシュ1個＋他の系統：仮面スピリットに1個
    const s1 = game("p19-summon-ok")
    s1.turnPlayer = "p1"
    const kuuga = putSpirit(s1, "p1", KUUGA, 1)
    const p19 = putSpirit(s1, "p1", ZERO_ONE, 1)
    const tcBefore = s1.players.p1.trashCores
    fireSummonTrigger(s1, "p1", p19)
    assert(s1.players.p1.trashCores === tcBefore + 1, "7a: ボイドからトラッシュにコア1個置かれる")
    assert(kuuga.cores === 2, `7a: 他の系統「仮面」スピリットにコア1個置かれる（実際 ${kuuga.cores}）`)
    assert(p19.cores === 1, "7a: このスピリット自身には置かれない")

    // 7b: 召喚時：条件に合わないスピリットしか無い場面 → トラッシュ+1 のみで非仮面には置かれない
    const s2 = game("p19-summon-no-kamen")
    s2.turnPlayer = "p1"
    const green0 = putSpirit(s2, "p1", GREEN0, 1)
    const p19b = putSpirit(s2, "p1", ZERO_ONE, 1)
    const tcBefore2 = s2.players.p1.trashCores
    fireSummonTrigger(s2, "p1", p19b)
    assert(s2.players.p1.trashCores === tcBefore2 + 1, "7b: 仮面がいなくてもトラッシュへのコア1個は置かれる")
    assert(green0.cores === 1, "7b: 非仮面のスピリットにはコアが置かれない")

    // 7c: Lv2 アタック時：3コスト支払って回復（対話で承諾）
    const s3 = game("p19-attack-refresh", true)
    s3.turnPlayer = "p1"
    s3.phase = "attack"
    s3.players.p1.reserve = 5
    const p19c = putSpirit(s3, "p1", ZERO_ONE, 4) // Lv2
    assert(act(s3, "p1", { type: "attack", instanceId: p19c.instanceId }) === null, "7c: P19-20 Lv2 でアタック宣言")
    assert(s3.pendingChoice !== null, "7c: 3コスト支払いの任意確認が出る")
    let guard3 = 0
    while (s3.pendingChoice && guard3++ < 10) {
        const pc3 = s3.pendingChoice
        const err3 = act(s3, pc3.pid, {
            type: "resolveChoice",
            ...(pc3.options && pc3.options.length > 0 ? { option: pc3.options[0] } : {}),
            ...(pc3.candidates.length > 0 ? { instanceId: pc3.candidates[0] } : {}),
        })
        assert(err3 === null, `7c: 選択に答えられる（${pc3.prompt} / ${err3}）`)
    }
    assert(!p19c.isRested, "7c: 3コスト支払って回復した")
    assert(s3.players.p1.trashCores === 3, `7c: 3コアをトラッシュへ支払った（実際 ${s3.players.p1.trashCores}）`)

    // 7d: Lv2 アタック時：任意を断る → 支払わず疲労のまま
    const s4 = game("p19-attack-decline", true)
    s4.turnPlayer = "p1"
    s4.phase = "attack"
    s4.players.p1.reserve = 5
    const p19d = putSpirit(s4, "p1", ZERO_ONE, 4)
    assert(act(s4, "p1", { type: "attack", instanceId: p19d.instanceId }) === null, "7d: アタック宣言")
    assert(s4.pendingChoice !== null, "7d: 確認が出る")
    assert(act(s4, s4.pendingChoice!.pid, { type: "resolveChoice" }) === null, "7d: 断る")
    assert(p19d.isRested && s4.players.p1.reserve === 5, "7d: 断ったので疲労のまま・コアも減らない")

    // 7e: Lv1 アタック時 → 発揮しない
    const s5 = game("p19-attack-lv1", true)
    s5.turnPlayer = "p1"
    s5.phase = "attack"
    s5.players.p1.reserve = 5
    const p19e = putSpirit(s5, "p1", ZERO_ONE, 1) // Lv1
    assert(act(s5, "p1", { type: "attack", instanceId: p19e.instanceId }) === null, "7e: Lv1 でアタック宣言")
    assert(s5.pendingChoice === null && p19e.isRested && s5.players.p1.reserve === 5, "7e: Lv1 では回復効果が発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part2150）")
