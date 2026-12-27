// smoke パート2055（BS47-033 剣獣女王メーディア：F47-4 コア除去効果の対象指定し直し。Q7576〜Q7582）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const MEDEIA = "BS47-033" // 剣獣女王メーディア（緑・スピリット・コスト4・系統：界渡/剣獣）
const SWORD = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2・系統：剣獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const ARMOR_GREEN = "BS21-029" // リシアキリン（白・スピリット・コスト2・【重装甲：赤/緑】）
const ARMOR_PURPLE = "BSC30-011" // 機巧忍者ウラカゲ（白・スピリット・コスト5・【重装甲：紫/黄/青】）
const KAGEMUSHA = "BS33-033" // 機巧獣ショウエン（【影武者】。ソウルコアが置かれた自分のスピリットが対象のとき）
const MAOUJO = "BSC05-017" // 古の魔王城（紫・ネクサス・場の付け替え chosenOwn）
const DRAIN = "BS01-X02" // 魔界七将デスペラード（coreDrainAllOthers）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MEDEIA).name === "剣獣女王メーディア" && getCard(MEDEIA).type === "spirit" && getCard(MEDEIA).cost === 4, "MEDEIAは剣獣女王メーディア")
    assert(getCard(SWORD).name === "リーヴォルフ" && getCard(SWORD).family.includes("剣獣"), "SWORDは系統：剣獣")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(ARMOR_GREEN).name === "リシアキリン" && getCard(ARMOR_GREEN).effect.includes("重装甲：赤/緑"), "ARMOR_GREENは【重装甲：赤/緑】")
    assert(getCard(ARMOR_PURPLE).name === "機巧忍者ウラカゲ" && getCard(ARMOR_PURPLE).effect.includes("重装甲：紫"), "ARMOR_PURPLEは【重装甲：紫】")
    assert(getCard(KAGEMUSHA).name === "機巧獣ショウエン", "KAGEMUSHAは機巧獣ショウエン")
    assert(getCard(MAOUJO).name === "古の魔王城" && getCard(MAOUJO).type === "nexus", "MAOUJOは古の魔王城")
    assert(getCard(DRAIN).name === "魔界七将デスペラード" && getCard(DRAIN).effects.some((e) => e.kind === "triggered" && e.action.type === "coreDrainAllOthers"), "DRAINはcoreDrainAllOthers持ち")
    const e1 = getCard(MEDEIA).effects.find((e) => e.id === "BS47-033-e1")
    assert(e1?.kind === "targetRedirect" && e1.to === "summonedAndRedesignate", "BS47-033-e1は指定し直しの targetRedirect")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function chooseOption(s: GameState, pid: PlayerId, part: string): void {
    const pc = s.pendingChoice
    assert(pc?.pid === pid && pc.kind === "option", `${pid}への選択肢が出る（実際: ${pc?.pid}/${pc?.kind} ${pc?.prompt ?? ""}）`)
    const option = pc?.options?.find((o) => o.includes(part))
    assert(option !== undefined, `選択肢に「${part}」がある（実際: ${JSON.stringify(pc?.options)}）`)
    if (option !== undefined) assert(handleAction(s, pid, { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}

function skip(s: GameState, pid: PlayerId): void {
    assert(s.pendingChoice?.pid === pid, `${pid}への確認が出る`)
    assert(handleAction(s, pid, { type: "resolveChoice" }) === null, `${pid}が断る`)
}

function chooseTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    const pc = s.pendingChoice
    assert(pc?.pid === pid && pc.kind === "target", `${pid}への対象選択が出る（実際: ${pc?.pid}/${pc?.kind} ${pc?.prompt ?? ""}）`)
    assert(pc?.candidates.includes(instanceId) === true, `候補に指定先が含まれる（実際: ${JSON.stringify(pc?.candidates)}）`)
    assert(handleAction(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
}

// 召喚で置くコア数の支払い待ちに答える（keep 個置く選択肢を選ぶ）
function paySummon(s: GameState, pid: PlayerId, keep = 1): void {
    let guard = 0
    while (s.pendingChoice?.pid === pid && s.pendingChoice.effectCostPay && guard++ < 5) {
        const pc = s.pendingChoice
        const idx = pc.effectCostPay?.keepByOption?.indexOf(keep) ?? -1
        const option = pc.options?.[idx >= 0 ? idx : 0]
        assert(option !== undefined, "召喚の支払い選択肢がある")
        if (option === undefined) return
        assert(handleAction(s, pid, { type: "resolveChoice", option }) === null, `召喚コストを払ってコア${keep}個置く`)
    }
}

function summonMedeia(s: GameState, keep = 1): void {
    chooseOption(s, "p2", "剣獣女王メーディア")
    paySummon(s, "p2", keep)
}

console.log("=== 1. 動く: 剣獣が対象→1コスト支払って召喚→相手スピリットに指定し直してそのコアを取り除く（Q7576） ===")
{
    const s = game("medeia-one")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA]
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    summonMedeia(s)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === MEDEIA), "メーディアが召喚されている")
    assert(s.players.p2.reserve === reserveBefore - 2, `1コスト＋維持コア1個を払う（実際: ${s.players.p2.reserve}）`)
    chooseTarget(s, "p2", actorSpirit.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 3, "元の剣獣のコアは減らない")
    assert(actorSpirit.cores === 2, `指定し直した相手スピリットのコア2個が取り除かれる（実際: ${actorSpirit.cores}）`)
}

console.log("=== 2. 動かない: 「スピリットすべて」は変更できず、召喚したメーディアも対象になる（Q7582） ===")
{
    const s = game("medeia-all-both")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "both", from: ["spirit"], to: "trash", target: "all", count: 1,
    })
    summonMedeia(s, 2)
    assert(s.pendingChoice === null, "陣営の指定し直しは聞かれない")
    assert(sword.cores === 2 && actorSpirit.cores === 2, "お互いのスピリットすべてのコア1個ずつが取り除かれる")
    const medeia = s.players.p2.field.spirits.find((sp) => sp.cardId === MEDEIA)
    assert(medeia !== undefined && medeia.cores === 1, `召喚したメーディアも対象になりコアが1個減る（実際: ${medeia?.cores}）`)
}

console.log("=== 3. 動かない: 元の条件に合わない対象・【重装甲：緑】持ちは指定できない（Q7579） ===")
{
    const s = game("medeia-candidates")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    const armor = put(s, "p1", ARMOR_GREEN, 3)
    const highCost = put(s, "p1", MEDEIA, 3) // コスト4（元の条件コスト3以下に合わない）
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1,
        filter: { kinds: ["spirit"], cost: { max: 3 } },
    })
    // 候補はコスト3以下の p2 スピリット＝剣獣だけなので指定は確定し、提示が出る
    summonMedeia(s)
    const pc = s.pendingChoice
    assert(pc?.pid === "p2" && pc.kind === "target", "指定し直しの対象選択が出る")
    assert(pc?.candidates.includes(actorSpirit.instanceId) === true, "条件に合う相手スピリットは指定できる")
    assert(pc?.candidates.includes(sword.instanceId) === true, "元の剣獣も指定できる")
    assert(pc?.candidates.includes(armor.instanceId) !== true, "【重装甲：緑】持ちは指定できない")
    assert(pc?.candidates.includes(highCost.instanceId) !== true, "元の条件（コスト3以下）に合わない対象は指定できない")
    chooseTarget(s, "p2", actorSpirit.instanceId)
    assert(actorSpirit.cores === 2 && sword.cores === 3, "指定し直した対象のコアが取り除かれる")
}

console.log("=== 4. 動く: 手札に2枚あれば2枚とも召喚でき、最後の指定が有効（Q7580） ===")
{
    const s = game("medeia-two")
    const sword = put(s, "p2", SWORD, 3)
    const first = put(s, "p1", VANILLA, 4)
    const second = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA, MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    summonMedeia(s)
    chooseTarget(s, "p2", first.instanceId)
    // 2枚目の提示が続く
    summonMedeia(s)
    chooseTarget(s, "p2", second.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.field.spirits.filter((sp) => sp.cardId === MEDEIA).length === 2, "メーディア2枚とも召喚されている")
    assert(first.cores === 4, "1枚目の指定先のコアは減らない")
    assert(second.cores === 2, "最後に召喚された方の指定先のコア2個が取り除かれる")
    assert(sword.cores === 3, "元の剣獣のコアは減らない")
}

console.log("=== 5. 動かない: 断った場合は元の対象のまま ===")
{
    const s = game("medeia-decline")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    skip(s, "p2")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 1, "元の剣獣のコア2個が取り除かれる")
    assert(actorSpirit.cores === 4, "相手スピリットのコアは減らない")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}

console.log("=== 6. 動く: 「相手のスピリットすべて」は陣営を指定し直せる（Q7581） ===")
{
    const s = game("medeia-all-side")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "all", count: 1,
    })
    summonMedeia(s, 2)
    chooseOption(s, "p2", "アキラのスピリット")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(actorSpirit.cores === 2, "指定し直した陣営（効果の使用者側）のコアが取り除かれる")
    assert(sword.cores === 3, "元の陣営の剣獣のコアは減らない")
    const medeia = s.players.p2.field.spirits.find((sp) => sp.cardId === MEDEIA)
    assert(medeia !== undefined && medeia.cores === 2, "メーディアのコアは減らない")
}

console.log("=== 7. 動く: 2体指定でも召喚1回で2体とも指定し直せる（Q7577） ===")
{
    const s = game("medeia-two-targets")
    const sword = put(s, "p2", SWORD, 3)
    const other = put(s, "p2", VANILLA, 3)
    const extra = put(s, "p2", VANILLA, 3)
    const actorA = put(s, "p1", VANILLA, 3)
    const actorB = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", targets: 2, count: 1,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    chooseTarget(s, "p1", sword.instanceId)
    chooseTarget(s, "p1", other.instanceId)
    summonMedeia(s)
    chooseTarget(s, "p2", actorA.instanceId)
    chooseTarget(s, "p2", actorB.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 3 && other.cores === 3 && extra.cores === 3, "元の2体と指定されなかった個体のコアは減らない")
    assert(actorA.cores === 2 && actorB.cores === 2, "指定し直した2体のコア1個ずつが取り除かれる")
}

console.log("=== 8. 動かない: 非対話では提示しない ===")
{
    const s = game("medeia-noninteractive", false)
    const sword = put(s, "p2", SWORD, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    assert(s.pendingChoice === null, "提示は出ない")
    assert(sword.cores === 1, "元の剣獣のコア2個が取り除かれる")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}

console.log("=== 9. 動く: 「コア2個をリザーブに置くことでドロー」は対象だけ指定し直し、ドローは使用者のまま（Q7578） ===")
{
    const s = game("medeia-pay")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA]
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, {
        type: "pay",
        cost: { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2, filter: { kinds: ["spirit", "ultimate"] } },
        then: { type: "draw", count: 1 },
    } as never)
    chooseOption(s, "p1", "発動する")
    summonMedeia(s)
    chooseTarget(s, "p2", actorSpirit.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(actorSpirit.cores === 2 && sword.cores === 3, "指定し直した対象のコア2個がリザーブに置かれる")
    assert(s.players.p1.hand.length === handBefore + 1, "ドローするのは効果の使用者のまま")
}

console.log("=== 10. 動く: 紫のコア除去では【重装甲：紫】持ちを指定できる（Q7579） ===")
{
    const s = game("medeia-armor-purple")
    const sword = put(s, "p2", SWORD, 3)
    const armor = put(s, "p1", ARMOR_PURPLE, 4)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1,
        filter: { kinds: ["spirit", "ultimate"] },
    }, undefined, ["purple"], "magic")
    summonMedeia(s)
    const pc = s.pendingChoice
    assert(pc?.candidates.includes(armor.instanceId) === true, "【重装甲：紫】持ちは指定できる（発揮するのは相手の効果）")
    chooseTarget(s, "p2", armor.instanceId)
    assert(armor.cores === 3 && sword.cores === 3, "指定し直した【重装甲：紫】持ちのコアが取り除かれる")
}

console.log("=== 11. 動く: 【影武者】と両方あるときは同じ確認で選べる（TARGET_REDIRECT §1） ===")
{
    const s = game("medeia-kagemusha")
    const sword = put(s, "p2", SWORD, 4)
    s.players.p2.soulCore = { zone: "instance", instanceId: sword.instanceId }
    sword.soulCoreOn = true
    const actorSpirit = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA, KAGEMUSHA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    const pc = s.pendingChoice
    assert(pc?.pid === "p2" && pc.kind === "option", "持ち主への確認が1回出る")
    assert(pc?.options?.some((o) => o.includes("剣獣女王メーディア")) === true, "メーディアの選択肢が並ぶ")
    assert(pc?.options?.some((o) => o.includes("影武者")) === true, "【影武者】の選択肢も同じ確認に並ぶ")
    chooseOption(s, "p2", "影武者")
    let guard = 0
    while (s.pendingChoice?.pid === "p2" && guard++ < 5) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("コア2個")) ?? s.pendingChoice.options?.[0]
        assert(opt !== undefined, `影武者の召喚の支払い選択肢がある（実際: ${s.pendingChoice.prompt} ${JSON.stringify(s.pendingChoice.options)}）`)
        if (opt === undefined) break
        assert(handleAction(s, "p2", { type: "resolveChoice", option: opt }) === null, "影武者の召喚コストを払う")
        if (!s.pendingChoice?.effectCostPay) break
    }
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
    const summoned = s.players.p2.field.spirits.find((sp) => sp.cardId === KAGEMUSHA)
    assert(summoned !== undefined && summoned.cores === 1, "【影武者】が召喚され、付け替え先としてコア1個が取り除かれる")
    assert(sword.cores === 4 && actorSpirit.cores === 4, "元の剣獣と相手スピリットのコアは減らない")
}

console.log("=== 12. 動く: 場の付け替え（古の魔王城）とも同じ確認で選べる ===")
{
    const s = game("medeia-maoujo")
    const sword = put(s, "p2", SWORD, 3)
    const other = put(s, "p2", VANILLA, 3)
    const nexus = createInstance(MAOUJO, s.turn, 1)
    s.players.p2.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1,
        filter: { kinds: ["spirit", "ultimate"] },
    }, undefined, ["purple"], "magic")
    chooseTarget(s, "p1", sword.instanceId)
    const pc = s.pendingChoice
    assert(pc?.options?.some((o) => o.includes("剣獣女王メーディア")) === true, "メーディアの選択肢が並ぶ")
    assert(pc?.options?.some((o) => o.includes("のみに付け替える")) === true, "場の付け替えの選択肢も同じ確認に並ぶ")
    chooseOption(s, "p2", "ロクケラトプスのみに付け替える")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(other.cores === 2 && sword.cores === 3, "付け替え先のコアだけが取り除かれる")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}

console.log("=== 13. 動く: Lv2『自分のアタックステップ開始時』手札に戻ることができる（033-2） ===")
{
    const s = game("medeia-lv2")
    const medeia = put(s, "p2", MEDEIA, 2)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(s.pendingChoice?.pid === "p2", "Lv2効果の確認が出る")
    chooseOption(s, "p2", "発動")
    assert(!s.players.p2.field.spirits.includes(medeia), "場から離れる")
    assert(s.players.p2.hand.includes(MEDEIA), "手札に戻る")
}


console.log("=== 14. 動く: spread（合計個数の配分）でも配分を指定し直せる ===")
{
    const s = game("medeia-spread")
    const sword = put(s, "p2", SWORD, 2)
    const other = put(s, "p2", VANILLA, 2)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", target: "spread", count: 3, side: "opponent", from: ["spirit"], to: "reserve",
    } as never, undefined, ["purple"], "magic")
    // 配分の宣言（剣獣2個＋もう1体1個）
    chooseTarget(s, "p1", sword.instanceId)
    chooseTarget(s, "p1", sword.instanceId)
    // 残り1個はもう1体に自動で割り当てられ、配分が出そろって提示が出る
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "option", "配分宣言後に提示が出る")
    summonMedeia(s)
    chooseTarget(s, "p2", actorSpirit.instanceId)
    chooseTarget(s, "p2", actorSpirit.instanceId)
    chooseTarget(s, "p2", other.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 2, "剣獣のコアは減らない")
    assert(actorSpirit.cores === 1 && other.cores === 1, "指定し直した配分（相手2個＋もう1体1個）どおり取り除かれる")
}

console.log("=== 15. 動かない: 同じ確認で断ったら場の付け替えを重ねて聞かない ===")
{
    const s = game("medeia-decline-field")
    const sword = put(s, "p2", SWORD, 2)
    const other = put(s, "p2", VANILLA, 2)
    const nexus = createInstance(MAOUJO, s.turn, 1)
    s.players.p2.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", count: 1, side: "opponent", from: ["spirit"], to: "reserve",
        filter: { kinds: ["spirit", "ultimate"] },
    }, undefined, ["purple"], "magic")
    chooseTarget(s, "p1", sword.instanceId)
    assert(s.pendingChoice?.options?.some((o) => o.includes("付け替える")) === true, "前提：場の付け替えも同じ確認に並ぶ")
    skip(s, "p2")
    assert(s.pendingChoice === null, "断ったら重ねて聞かず解決する")
    assert(sword.cores === 1 && other.cores === 2, "元の対象のまま")
}

console.log("=== 16. 動く: coreDrainAllOthers は対象を変更できず召喚だけでき、召喚したメーディアも対象になる ===")
{
    const s = game("medeia-drain")
    const drainer = put(s, "p1", DRAIN, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    const sword = put(s, "p2", SWORD, 3)
    const other = put(s, "p2", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", drainer, { type: "coreDrainAllOthers" })
    const pc = s.pendingChoice
    assert(pc?.pid === "p2" && pc.kind === "option", "前提：持ち主への召喚の確認が出る")
    assert(pc?.options?.length === 1 && pc.options[0]?.includes("剣獣女王メーディア") === true, "選択肢はメーディアの召喚だけ（対象の付け替えは並ばない）")
    summonMedeia(s, 2)
    assert(s.pendingChoice === null, "対象の指定し直しは聞かれない")
    const medeia = s.players.p2.field.spirits.find((sp) => sp.cardId === MEDEIA)
    assert(medeia !== undefined && medeia.cores === 1, `召喚したメーディアも対象になりコアが1個減る（実際: ${medeia?.cores}）`)
    assert(sword.cores === 2 && other.cores === 2 && actorSpirit.cores === 2, "このスピリット以外のすべてのコア1個ずつが取り除かれる")
    assert(drainer.cores === 3, "発生源のコアは減らない")
}

console.log("=== 17. 動かない: coreDrainAllOthers の召喚を断ったらそのまま解決する ===")
{
    const s = game("medeia-drain-decline")
    const drainer = put(s, "p1", DRAIN, 3)
    const sword = put(s, "p2", SWORD, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", drainer, { type: "coreDrainAllOthers" })
    assert(s.pendingChoice?.pid === "p2", "前提：持ち主への召喚の確認が出る")
    skip(s, "p2")
    assert(s.pendingChoice === null, "断ったら重ねて聞かず解決する")
    assert(sword.cores === 2, "剣獣のコア1個が取り除かれる")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}

console.log("=== 18. 動く: removeCores target:event は対象を変更できず召喚だけでき、召喚したメーディアは対象にならない ===")
{
    const s = game("medeia-event")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", from: ["spirit"], target: "event", to: "trash", count: 2,
    }, sword.instanceId)
    const pc = s.pendingChoice
    assert(pc?.pid === "p2" && pc.kind === "option", "前提：持ち主への召喚の確認が出る")
    assert(pc?.options?.length === 1 && pc.options[0]?.includes("剣獣女王メーディア") === true, "選択肢はメーディアの召喚だけ（対象の付け替えは並ばない）")
    summonMedeia(s, 2)
    assert(s.pendingChoice === null, "対象の指定し直しは聞かれない")
    assert(sword.cores === 1, `元の対象（剣獣）のコア2個が取り除かれる（実際: ${sword.cores}）`)
    const medeia = s.players.p2.field.spirits.find((sp) => sp.cardId === MEDEIA)
    assert(medeia !== undefined && medeia.cores === 2, "召喚したメーディアは対象にならずコアは減らない")
    assert(actorSpirit.cores === 3, "相手スピリットのコアは減らない")
}

console.log("=== 19. 動かない: target:event の対象が剣獣でなければ提示しない ===")
{
    const s = game("medeia-event-nonsword")
    const sword = put(s, "p2", SWORD, 3)
    const target = put(s, "p2", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", from: ["spirit"], target: "event", to: "trash", count: 2,
    }, target.instanceId)
    assert(s.pendingChoice === null, "提示は出ない")
    assert(target.cores === 1 && sword.cores === 3, "対象のコアだけが取り除かれる")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}
