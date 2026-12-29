// smoke パート2209（BS48-069・071・072、SD51-X03：FW1-7・8・9・24・25。docs/design/WAVE1_GW_PLAN.md・WAVE1_GW_PARTS.md、#2426 2本目）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"
import { usableGrandwalkerDomains, usableGrandwalkerSkills } from "../../server/src/logic/grandwalker/skill"
import { grandwalkerSkillBlockedFor, grandwalkerSkills } from "../../shared/rules"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const C069 = "BS48-069" // エジットの天使メジェエル（黄・アルティメット・コスト4）
const C071 = "BS48-071" // 砂海賊神官ヒトコブ（青・アルティメット・コスト3・獣頭）
const C072 = "BS48-072" // 砂海剣王ジャスラーン（青・アルティメット・コスト6・獣頭）
const X03 = "SD51-X03" // 超星使徒スピッツァードラゴン（6色・スピリット・コスト6）
const GW_YELLOW = "BSC32-019" // クラッキー・レイ（黄・創界神。《神託》〔天霊/想獣/界渡/化神〕スピリット）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神。【神技：2】）
const SETO = "BS45-X09" // 創界神セト（青・創界神）
const DAN = "BS47-X08" // 創界神トト（創界神。【神域】）
const TAIFORM = "BS45-X06" // 砂海嵐神タイフォーム（青・アルティメット・コスト8・獣頭）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const COST2 = "BS01-003" // テラノセイバー（スピリット・コスト2）
const COST3 = "BS01-008" // メタルバーン（スピリット・コスト3）
const COST4 = "BS01-012" // トライソードン（スピリット・コスト4）
const COST6 = "BS01-020" // 翼刃竜スティラノドン（スピリット・コスト6）
const COST9 = "BS04-X13" // 魔龍帝ジークフリード（スピリット・コスト9）
const BRAVE = "SD26-009" // 火槍アルタイル（ブレイヴ。合体条件：コスト3以上のアルティメット）
const LIFE_BURST = "BS15-076" // 妖華吸血爪（バースト：自分のライフ減少後、2ドロー）
const IMMUNE_BURST = "BS43-071" // 選ばれし探索者アレックス（セット中は一切の効果を受けないバースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C069).name === "エジットの天使メジェエル" && getCard(C069).type === "ultimate" && getCard(C069).cost === 4, "BS48-069 確認")
    assert(getCard(C071).name === "砂海賊神官ヒトコブ" && getCard(C071).family.includes("獣頭"), "BS48-071 確認")
    assert(getCard(C072).name === "砂海剣王ジャスラーン" && getCard(C072).family.includes("獣頭"), "BS48-072 確認")
    assert(getCard(X03).name === "超星使徒スピッツァードラゴン" && getCard(X03).type === "spirit" && getCard(X03).cost === 6, "SD51-X03 確認")
    assert(getCard(GW_YELLOW).name === "クラッキー・レイ" && getCard(GW_YELLOW).oracle?.targets[0]?.cardType === "spirit", "クラッキー・レイの神託はスピリット対象")
    assert(getCard(APOLLON).name === "創界神アポローン" && getCard(SETO).name === "創界神セト" && getCard(DAN).name === "創界神トト", "創界神3種の名前")
    assert(getCard(TAIFORM).name === "砂海嵐神タイフォーム", "BS45-X06 確認")
    assert(getCard(COST2).cost === 2 && getCard(COST3).cost === 3 && getCard(COST4).cost === 4 && getCard(COST6).cost === 6 && getCard(COST9).cost === 9, "コスト札の確認")
    assert(getCard(BRAVE).type === "brave", "ブレイヴ確認")
    assert(getCard(LIFE_BURST).effects.some((e) => e.kind === "burst" && e.event === "ownLifeDamaged"), "LIFE_BURSTはライフ減少後バースト")
    assert(getCard(IMMUNE_BURST).name === "選ばれし探索者アレックス", "BS43-071 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.spirits.push(br)
    attachBrave(s, pid, host, br)
    refreshLevelAsOverrides(s)
    return br
}

console.log("=== 1. BS48-069-1 FW1-7: 系統付与と《神託》でスピリット扱い（召喚時／配置時デッキ3枚／合わない神託では置けない） ===")
{
    // 召喚時：天霊スピリット対象の神託でコアが置ける
    const s = game("069-oracle-summon")
    const gw = putGw(s, "p1", GW_YELLOW, 0)
    s.players.p1.life = 6
    s.players.p1.hand = [C069]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "069を召喚")
    const inst = s.players.p1.field.ultimates[0]!
    assert(spiritHasFamily(s, "p1", inst, "天霊") && spiritHasFamily(s, "p1", inst, "妖戒"), "系統9種を得ている")
    assert(gw.cores === 1, `召喚時の神託でコア+1（実際${gw.cores}）`)
}
{
    // 配置時：デッキ上3枚の中の069が天霊スピリットとして数える（Q19561）
    const s = game("069-oracle-deploy")
    s.players.p1.deck = [C069, VANILLA, VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [GW_YELLOW]
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 }) === null, "クラッキー・レイを配置")
    const gw = s.players.p1.field.grandwalkers[0]!
    assert(gw.cores === 1, `配置時のデッキ3枚で069が数えられコア+1（実際${gw.cores}）`)
    assert(s.players.p1.trashCards.includes(C069), "069はトラッシュに置かれた")
}
{
    // 動かない：界渡スピリット対象の神託（アポローン）では、069はスピリット扱いにならない
    const s = game("069-oracle-no")
    const gw = putGw(s, "p1", APOLLON, 0)
    s.players.p1.life = 6
    s.players.p1.hand = [C069]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "069を召喚")
    assert(gw.cores === 0, "界渡対象の神託では069でコアは置けない")
}
{
    // 召喚条件：ライフ7では召喚できない
    const s = game("069-cond")
    s.players.p1.life = 7
    s.players.p1.hand = [C069]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "ライフ7では069を召喚できない")
}

console.log("=== 2. BS48-069-2: 召喚時トラッシュコア1個をライフへ＋同名相手創界神を各1つ残して破壊 ===")
{
    const s = game("069-summon")
    s.players.p1.life = 5
    s.players.p1.trashCores = 2
    putGw(s, "p2", APOLLON, 1)
    putGw(s, "p2", APOLLON, 2)
    putGw(s, "p2", SETO, 1)
    s.players.p1.hand = [C069]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "069を召喚")
    assert(s.players.p1.life === 6 && s.players.p1.trashCores === 2 + 4 - 1, `トラッシュのコア1個がライフへ（召喚コスト4個がトラッシュへ行った後。life${s.players.p1.life} trash${s.players.p1.trashCores}）`)
    const oppGws = s.players.p2.field.grandwalkers
    assert(oppGws.length === 2 && oppGws.filter((g) => g.cardId === APOLLON).length === 1 && oppGws.some((g) => g.cardId === SETO), "同名の相手創界神がそれぞれ1つだけ残る")
}

console.log("=== 3. BS48-071-1・2: 召喚条件ライフ2以上／召喚時コア1個を砂海か創界神セトへ ===")
{
    const s = game("071-cond-ng")
    s.players.p1.life = 1
    s.players.p1.hand = [C071]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "ライフ1では071を召喚できない")
}
{
    // 非対話：砂海（自身）に置く
    const s = game("071-summon-self")
    s.players.p1.life = 2
    s.players.p1.hand = [C071]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ライフ2で071を召喚")
    const inst = s.players.p1.field.ultimates[0]!
    assert(inst.cores === 2, `召喚時のコア1個が砂海の自身に置かれる（実際${inst.cores}）`)
}
{
    // 対話：創界神セトを選ぶ
    const s = game("071-summon-seto", true)
    const seto = putGw(s, "p1", SETO, 0)
    s.players.p1.life = 5
    s.players.p1.hand = [C071]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "071を召喚（対話）")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "置き先の選択が出る")
    const label = (s.pendingChoice!.options ?? []).find((o) => o.includes("創界神セト"))!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: label }) === null, "創界神セトを選ぶ")
    assert(seto.cores === 1, `セトにコア+1（実際${seto.cores}）`)
    assert(s.players.p1.field.ultimates[0]!.cores === 1, "自身には置かれない")
}

console.log("=== 4. BS48-071-3 FW1-8: タイフォームの「コスト3/6」→「2/3/6/9」（Lv4・自アタックステップのみ） ===")
function taiformAttack(seed: string, milled: string, c071Cores: number | null): GameState {
    const s = game(seed)
    if (c071Cores !== null) putUltimate(s, "p1", C071, c071Cores)
    const tai = putUltimate(s, "p1", TAIFORM, 1)
    s.players.p2.deck = [milled, VANILLA, VANILLA, ...s.players.p2.deck]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: tai.instanceId }) === null, "タイフォームでアタック")
    return s
}
{
    for (const [cardId, label] of [[COST2, "コスト2"], [COST9, "コスト9"], [COST3, "コスト3"], [COST6, "コスト6"]] as const) {
        const s = taiformAttack(`071-rewrite-${label}`, cardId, 2)
        const tai = s.players.p1.field.ultimates.find((u) => u.cardId === TAIFORM)!
        assert(!tai.isRested, `071 Lv4の自アタックステップでは${label}が落ちてもタイフォームが回復する`)
    }
    const s4 = taiformAttack("071-rewrite-cost4", COST4, 2)
    assert(s4.players.p1.field.ultimates.find((u) => u.cardId === TAIFORM)!.isRested, "コスト4では回復しない")
    const sLv3 = taiformAttack("071-rewrite-lv3", COST2, 1)
    assert(sLv3.players.p1.field.ultimates.find((u) => u.cardId === TAIFORM)!.isRested, "071がLv3では書き換わらない")
    const sNone = taiformAttack("071-rewrite-none", COST2, null)
    assert(sNone.players.p1.field.ultimates.find((u) => u.cardId === TAIFORM)!.isRested, "071がいなければコスト2では回復しない")
}
{
    // 他ステップ：メインステップでタイフォームの効果を解決しても書き換わらない
    const s = game("071-rewrite-main")
    putUltimate(s, "p1", C071, 2)
    const tai = putUltimate(s, "p1", TAIFORM, 1)
    tai.isRested = true
    s.players.p2.deck = [COST2, VANILLA, VANILLA, ...s.players.p2.deck]
    const e1 = getCard(TAIFORM).effects.find((e) => e.id === "BS45-X06-e1")!
    resolveAction(s, "p1", tai, (e1 as unknown as { action: never }).action)
    assert(tai.isRested, "メインステップではコスト2で回復しない")
}
{
    // 他カード：発生源がタイフォームでない costIn [3,6] の条件は書き換わらない
    const s = game("071-rewrite-other")
    putUltimate(s, "p1", C071, 2)
    const other = putSpirit(s, "p1", VANILLA, 1)
    other.isRested = true
    s.phase = "attack"
    s.players.p2.deck = [COST2, VANILLA, VANILLA, ...s.players.p2.deck]
    resolveAction(s, "p1", other, {
        type: "sequence",
        actions: [
            { type: "placeDeckTopToTrash", side: "opponent", count: 3 },
            { type: "if", cond: { last: { costIn: [3, 6] } }, then: { type: "refresh", target: "self" } },
        ],
    } as never)
    assert(other.isRested, "タイフォーム以外の効果のコスト3/6は書き換わらない")
}

console.log("=== 5. BS48-072-1・2: 召喚条件獣頭／召喚時コスト8以下破壊＋コア1個ずつ ===")
{
    const s = game("072-cond-ng")
    s.players.p1.hand = [C072]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "獣頭がいなければ072を召喚できない")
}
{
    const s = game("072-summon")
    putUltimate(s, "p1", C071, 1)
    const seto = putGw(s, "p1", SETO, 0)
    const victim = putSpirit(s, "p2", COST6, 1)
    putUltimate(s, "p2", TAIFORM, 1)
    s.players.p1.hand = [C072]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "072を召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === victim.instanceId), "コスト8以下の相手スピリットを破壊")
    assert(s.players.p2.field.ultimates.length === 1, "相手アルティメットは破壊されない")
    const inst = s.players.p1.field.ultimates.find((u) => u.cardId === C072)!
    assert(inst.cores === 2 && seto.cores === 2, `破壊したので自身と青の創界神にコア1個ずつ（セトは神託でも+1。自身${inst.cores} セト${seto.cores}）`)
}
{
    // 破壊できなければコアは置かれない
    const s = game("072-summon-none")
    putUltimate(s, "p1", C071, 1)
    const seto = putGw(s, "p1", SETO, 0)
    putUltimate(s, "p2", TAIFORM, 1)
    s.players.p1.hand = [C072]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "072を召喚（対象なし）")
    const inst = s.players.p1.field.ultimates.find((u) => u.cardId === C072)!
    assert(inst.cores === 1 && seto.cores === 1, "破壊しなければ効果のコアは置かれない（セトの1個は神託分）")
}

console.log("=== 6. BS48-072-3 FW1-9: 合体中Lv4アタック中、相手の【神技】停止（ボタンも出ない・神域は止めない） ===")
function skillScene(seed: string, combined: boolean, cores: number): GameState {
    const s = game(seed, true)
    const inst = putUltimate(s, "p1", C072, cores)
    if (combined) combineBrave(s, "p1", inst, BRAVE)
    putSpirit(s, "p1", VANILLA, 1) // アポローン【神技】の破壊対象
    putGw(s, "p2", APOLLON, 4)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "072でアタック")
    // アタック時回復の任意確認に答えてフラッシュ窓へ進める
    for (let i = 0; i < 5 && s.pendingChoice !== null; i++) {
        const pending = s.pendingChoice
        assert(handleAction(s, pending.pid, { type: "resolveChoice", ...(!pending.optional && pending.options?.[0] !== undefined ? { option: pending.options[0]! } : {}) }) === null, "アタック時効果の確認に答える")
    }
    return s
}
{
    const s = skillScene("072-skill-blocked", true, 3)
    const apollon = s.players.p2.field.grandwalkers[0]!
    assert(grandwalkerSkillBlockedFor(s, "p2"), "合体中Lv4アタック中は相手の神技が止まる")
    assert(!grandwalkerSkillBlockedFor(s, "p1"), "自分の神技は止まらない")
    assert(grandwalkerSkills(s, "p2", apollon).length === 0, "画面の神技ボタンが出ない")
    const skillId = getCard(APOLLON).effects.find((e) => (e as { ability?: string }).ability === "skill")!.id
    assert(validateActivateAbility(s, "p2", apollon.instanceId, skillId) !== null, "サーバー検証でも神技を拒否する")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: apollon.instanceId, effectId: skillId }) !== null, "神技の起動操作が拒否される")
    assert(usableGrandwalkerSkills(s, "p2", apollon, 0, () => true, null).length === 0, "他カード経由の神技発揮も止まる")
    // AI列挙：p2の合法手に神技起動が無い
    assert(!enumerateLegalMoves(s, "p2").some((m) => m.action.type === "activateAbility"), "AIの合法手に神技起動が無い")
}
{
    // 神域は止めない
    const s = skillScene("072-domain-ok", true, 3)
    const dan = putGw(s, "p2", DAN, 3)
    const domains = usableGrandwalkerDomains(s, "p2", dan, 0, { type: "useGrandwalkerDomain", paidBy: "treatedAsPaid" }, undefined, () => true)
    assert(domains.length === 1, "【神域】は止まらない")
    assert(grandwalkerSkillBlockedFor(s, "p2"), "同じ場面で【神技】は止まる")
}
{
    const sNoBrave = skillScene("072-skill-nobrave", false, 3)
    assert(!grandwalkerSkillBlockedFor(sNoBrave, "p2"), "合体していなければ止まらない")
    const apollon = sNoBrave.players.p2.field.grandwalkers[0]!
    assert(grandwalkerSkills(sNoBrave, "p2", apollon).some((x) => x.missing === 0), "合体なしでは神技ボタンが出る")
    const sLv3 = skillScene("072-skill-lv3", true, 1)
    assert(!grandwalkerSkillBlockedFor(sLv3, "p2"), "Lv3では止まらない")
}
{
    // バトル外では止まらない
    const s = game("072-skill-outside", true)
    const inst = putUltimate(s, "p1", C072, 3)
    combineBrave(s, "p1", inst, BRAVE)
    s.phase = "attack"
    assert(!grandwalkerSkillBlockedFor(s, "p2"), "アタックしていなければ止まらない")
}

console.log("=== 7. BS48-072-4: Lv4アタック時ターン1回回復できる ===")
{
    const s = game("072-refresh")
    const inst = putUltimate(s, "p1", C072, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "072 Lv4でアタック")
    assert(!inst.isRested, "アタック時に回復できる")
    inst.isRested = true
    const e3 = getCard(C072).effects.find((e) => e.id === "BS48-072-e3")!
    resolveAction(s, "p1", inst, (e3 as unknown as { action: never }).action)
    assert(inst.isRested, "同じターン2回目は回復できない")
}

console.log("=== 8. SD51-X03-1前文: トラッシュで手札/デッキに戻らず入れ替わらない ===")
{
    const s = game("x03-trash")
    s.players.p1.trashCards = [X03, VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "超星使徒スピッツァードラゴン" } } as never)
    assert(s.players.p1.trashCards.includes(X03) && !s.players.p1.hand.includes(X03), "トラッシュのX03は手札に戻らない")
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "ロクケラトプス" } } as never)
    assert(s.players.p1.hand.includes(VANILLA), "対照：通常のカードは手札に戻る")
}

console.log("=== 9. SD51-X03-1 FW1-24・25: 相手バースト宣言に割り込んで1コスト召喚・破棄・コア2個配分 ===")
function burstScene(seed: string, interactive: boolean, burstCard: string, withGw: boolean): GameState {
    const s = game(seed, interactive)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    if (withGw) putGw(s, "p1", SETO, 1)
    s.players.p1.hand = [X03]
    placeBurst(s, "p2", burstCard)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    return s
}
{
    // 非対話：自動で召喚して破棄し、コア2個（創界神なし＝全部自身）
    const s = burstScene("x03-auto", false, LIFE_BURST, false)
    const inst = s.players.p1.field.spirits.find((sp) => sp.cardId === X03)
    assert(inst !== undefined, "X03が召喚された")
    assert(inst!.cores === 3, `維持1個＋ボイド2個が全部自身に置かれる（実際${inst!.cores}）`)
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(LIFE_BURST), "宣言されたバーストが破棄された")
    assert(s.players.p2.hand.length === 0, "破棄されたバーストは発揮しない（ドローしない）")
    assert(s.players.p1.reserve === 8, `1コスト＋維持1個を支払う（reserve${s.players.p1.reserve}）`)
}
{
    // 対話：提示→召喚する→配分を1個ずつ選ぶ
    const s = burstScene("x03-interactive", true, LIFE_BURST, true)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "まずバースト発動の確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を宣言")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.burstNegate?.handSummon !== undefined, "X03の割り込み提示が出る")
    // AI列挙：p1の合法手に「召喚する」とスキップがある
    const aiOptions = enumerateLegalMoves(s, "p1").map((m) => (m.action as { option?: string }).option)
    assert(aiOptions.includes("召喚する") && aiOptions.includes(undefined), "AIの合法手に召喚とスキップがある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚するを選ぶ")
    // 召喚の支払い選択・配分選択を順に答える（配分は創界神→自身の順に選んで1個ずつ）
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pending = s.pendingChoice
        if (pending.kind === "target") {
            const seto = s.players.p1.field.grandwalkers[0]
            const target = pending.candidates.includes(seto!.instanceId) && seto!.cores === 1
                ? seto!.instanceId
                : pending.candidates[0]!
            assert(handleAction(s, pending.pid, { type: "resolveChoice", instanceId: target }) === null, "配分の置き先を選ぶ")
        } else if (pending.options !== undefined && pending.options.length > 0) {
            assert(handleAction(s, pending.pid, { type: "resolveChoice", option: pending.options[0]! }) === null, "支払い等の選択に答える")
        } else {
            assert(handleAction(s, pending.pid, { type: "resolveChoice" }) === null, "選択を進める")
        }
    }
    const inst = s.players.p1.field.spirits.find((sp) => sp.cardId === X03)!
    const seto = s.players.p1.field.grandwalkers[0]!
    assert(inst !== undefined && inst.cores === 2 && seto.cores === 2, `コアを1個ずつ配分できる（自身${inst?.cores} セト${seto.cores}）`)
    assert(s.players.p2.burst === null && s.players.p2.hand.length === 0, "バーストは破棄され発揮しない")
}
{
    // 対話：断ればバーストは通常どおり発揮する
    const s = burstScene("x03-decline", true, LIFE_BURST, false)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を宣言")
    assert(s.pendingChoice?.burstNegate?.handSummon !== undefined, "X03の提示が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "召喚を断る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === X03), "X03は召喚されない")
    assert(s.players.p1.hand.includes(X03), "X03は手札に残る")
    assert(s.players.p2.hand.length === 2, "断ればバーストが発揮して2ドローする")
}
{
    // 破棄できないバースト（Q17115）：召喚とコア配置はでき、バーストは発揮する
    const s = burstScene("x03-immune", false, IMMUNE_BURST, false)
    const inst = s.players.p1.field.spirits.find((sp) => sp.cardId === X03)
    assert(inst !== undefined && inst.cores === 3, "破棄できないバーストでも召喚とコア2個は解決する")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === IMMUNE_BURST), "破棄できなかったバーストは発揮して召喚される")
}
{
    // 払えなければ提示しない
    const s = game("x03-cantpay", true)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 0
    s.players.p1.hand = [X03]
    placeBurst(s, "p2", LIFE_BURST)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を宣言")
    assert(s.pendingChoice?.burstNegate?.handSummon === undefined, "1コスト＋維持コアを払えなければ提示しない")
    assert(s.players.p2.hand.length === 2, "バーストは通常どおり発揮する")
}

console.log("=== 10. SD51-X03-2: Lv2-3アタック/ブロック時 BP7000以下破壊でき、破壊したら回復 ===")
{
    const s = game("x03-attack")
    const inst = putSpirit(s, "p1", X03, 2)
    const victim = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "X03 Lv2でアタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === victim.instanceId), "BP7000以下を破壊")
    assert(!inst.isRested, "破壊したので回復する")
}
{
    // BP7000超は破壊できず回復しない
    const s = game("x03-attack-big")
    const inst = putSpirit(s, "p1", X03, 2)
    putUltimate(s, "p2", TAIFORM, 3)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "X03でアタック（対象はBP21000）")
    assert(s.players.p2.field.ultimates.length === 1 && inst.isRested, "BP7000超は破壊できず回復もしない")
}
{
    // ブロック時
    const s = game("x03-block")
    const attacker = putUltimate(s, "p1", TAIFORM, 3)
    const inst = putSpirit(s, "p2", X03, 2)
    const victim = putSpirit(s, "p1", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: inst.instanceId }) === null, "X03でブロック")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === victim.instanceId), "ブロック時にBP7000以下を破壊")
    assert(!inst.isRested, "破壊したので回復する")
}
{
    // Lv1では発揮しない
    const s = game("x03-lv1")
    const inst = putSpirit(s, "p1", X03, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "X03 Lv1でアタック")
    assert(s.players.p2.field.spirits.length === 1 && inst.isRested, "Lv1では破壊も回復もしない")
}

console.log("すべてのチェックに合格しました 🎉（part2209）")
