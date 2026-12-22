// smoke パート1771（moveCards 召喚枝の pay 必須化：pay:"free"・pay:"cost"・想定外 pay の拒否）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const SPIRIT_COST1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SPIRIT_COST3 = "BS01-006" // ライト・ブレイドラ（赤・コスト3・軽減赤2）
const NEXUS_RED = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const PURPLE_SPIRIT = "BS01-027" // ウィル・オーブ（紫・コスト1・紫シンボル用）
const COST7_SPIRIT = "BS01-023" // 原始鳥フェニキオス（赤・コスト7）
const COST8_SPIRIT = "BS01-025" // 要塞龍ギガ（赤・コスト8）
const BURNING_FORCE = "BS21-073" // バーニングフォース（【連鎖：紫】コスト7召喚はコスト支払い・Q25175）
const PHASE_CHANGE = "BS22-080" // フェーズチェンジ（【連鎖：紫】コスト8以上召喚はコスト支払い・Q25224）
const AIBELIKSEN_BEAST = "BS35-039" // 己械人アイベリクセン -機獣モード-（Lv2破壊時召喚はコスト支払い・Q5803）
const AIBELIKSEN = "BS35-038" // 己械人アイベリクセン（白・コスト4・軽減白2）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SPIRIT_COST1).name === "ロクケラトプス" && getCard(SPIRIT_COST1).type === "spirit" && getCard(SPIRIT_COST1).cost === 1, "SPIRIT_COST1 はコスト1スピリット")
    assert(getCard(SPIRIT_COST3).type === "spirit" && getCard(SPIRIT_COST3).cost >= 2, "SPIRIT_COST3 はコスト2以上スピリット")
    assert(getCard(NEXUS_RED).type === "nexus", "NEXUS_RED はネクサス")
    assert(getCard(PURPLE_SPIRIT).type === "spirit" && getCard(PURPLE_SPIRIT).colors.includes("purple"), "PURPLE_SPIRIT は紫スピリット")
    assert(getCard(COST7_SPIRIT).type === "spirit" && getCard(COST7_SPIRIT).cost === 7, "COST7_SPIRIT はコスト7スピリット")
    assert(getCard(COST8_SPIRIT).type === "spirit" && getCard(COST8_SPIRIT).cost === 8, "COST8_SPIRIT はコスト8スピリット")
    assert(getCard(BURNING_FORCE).name === "バーニングフォース" && getCard(PHASE_CHANGE).name === "フェーズチェンジ", "BS21-073・BS22-080 確認")
    assert(getCard(AIBELIKSEN_BEAST).name === "己械人アイベリクセン -機獣モード-" && getCard(AIBELIKSEN).name === "己械人アイベリクセン", "BS35-039・BS35-038 確認")
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p1.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => SPIRIT_COST1)
    s.players.p2.deck = Array.from({ length: 40 }, () => SPIRIT_COST1)
    return s
}

console.log("=== 1. pay:'free' の召喚（手札・トラッシュ・オープン）：コストを支払わず維持コアだけで召喚 ===")
{
    const s = game("p1771-free-hand")
    s.players.p1.hand = [SPIRIT_COST3]
    s.players.p1.reserve = 1 // 維持コア1のみ（通常コストは払えない）
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SPIRIT_COST3), "手札から pay:'free' で維持コア1のみで召喚できる")
    assert(s.players.p1.reserve === 0, "コストは消費せず維持コア1のみ消費")
}
{
    const s = game("p1771-free-trash")
    s.players.p1.trashCards = [SPIRIT_COST3]
    s.players.p1.reserve = 1
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SPIRIT_COST3), "トラッシュから pay:'free' で維持コア1のみで召喚できる")
    assert(s.players.p1.reserve === 0, "コストは消費せず維持コア1のみ消費")
}
{
    const s = game("p1771-free-summonOrPlace")
    s.players.p1.deck = [NEXUS_RED, ...s.players.p1.deck]
    s.players.p1.reserve = 0
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", dest: "summonOrPlace", pay: "free", count: 1, pick: {} },
            { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
        ],
    })
    assert(s.players.p1.field.nexuses.some((nx) => nx.cardId === NEXUS_RED), "summonOrPlace + pay:'free' でネクサスを無償配置できる")
}

console.log("=== 2. 対話あり：強制の pay:'free' は任意扱いにならない ===")
{
    const s = game("p1771-free-mandatory-interactive", true)
    s.players.p1.hand = [SPIRIT_COST1, SPIRIT_COST3]
    s.players.p1.reserve = 1
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    assert(s.pendingChoice?.kind === "card", "候補2枚でカード選択待ちになる")
    assert(s.pendingChoice?.optional === false, "pay:'free' だけで optional:true に倒れない（強制のまま）")
    const skipErr = handleAction(s, "p1", { type: "resolveChoice" })
    assert(skipErr !== null, "強制の pay:'free' はスキップ拒否される")
    const pickErr = handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(pickErr === null, `選んだカードで再開できる (${pickErr})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SPIRIT_COST1), "選んだスピリットが召喚された")
}

console.log("=== 3. pay:'cost' の召喚：コア不足なら不発・足りればコストを支払って召喚（対話では任意） ===")
{
    const cost = getCard(SPIRIT_COST3).cost
    const s = game("p1771-cost-short")
    s.players.p1.hand = [SPIRIT_COST3]
    s.players.p1.reserve = cost // コスト分だけで維持コア1が足りない
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit" } })
    assert(s.players.p1.field.spirits.length === 0, "pay:'cost' で維持コア込みのコアが足りなければ召喚されない")
    assert(s.players.p1.hand.includes(SPIRIT_COST3), "手札に残る")
}
{
    const cost = getCard(SPIRIT_COST3).cost
    const s = game("p1771-cost-ok")
    s.players.p1.hand = [SPIRIT_COST3]
    s.players.p1.reserve = cost + 1
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit" } })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SPIRIT_COST3), "pay:'cost' でコスト＋維持コアがあれば召喚できる")
    assert(s.players.p1.reserve === 0, `コスト${cost}＋維持1を消費した (actual=${s.players.p1.reserve})`)
}
{
    const cost = getCard(SPIRIT_COST3).cost
    const s = game("p1771-cost-interactive", true)
    s.players.p1.hand = [SPIRIT_COST3]
    s.players.p1.reserve = cost + 1
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "cost", count: 1, pick: { cardType: "spirit" } })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.optional === true, "pay:'cost' は対話で候補1枚でも任意選択が出る")
    const skipErr = handleAction(s, "p1", { type: "resolveChoice" })
    assert(skipErr === null, `pay:'cost' の召喚を断れる (${skipErr})`)
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.includes(SPIRIT_COST3), "断ったら召喚されず手札に残る")
}

console.log("=== 4. 想定外（pay 省略・未対応値）は黙って無償召喚に倒さず例外で止める ===")
{
    const s = game("p1771-missing-pay")
    s.players.p1.hand = [SPIRIT_COST1]
    s.players.p1.reserve = 1
    const missingPay = { type: "moveCards", from: "hand", dest: "summon", count: 1, pick: { cardType: "spirit" } } as unknown as EffectAction
    let threw = false
    try {
        resolveAction(s, "p1", null, missingPay)
    } catch {
        threw = true
    }
    assert(threw, "pay が無い summon の moveCards は黙って無償召喚せず例外で止まる")
    assert(s.players.p1.field.spirits.length === 0, "召喚されていない")
}
{
    const s = game("p1771-field-cores-only-summon")
    s.players.p1.hand = [SPIRIT_COST1]
    s.players.p1.reserve = 1
    const unsupported: EffectAction = { type: "moveCards", from: "hand", dest: "summon", pay: "fieldCoresOnly", count: 1, pick: { cardType: "spirit" } }
    let threw = false
    try {
        resolveAction(s, "p1", null, unsupported)
    } catch {
        threw = true
    }
    assert(threw, "summon の pay:'fieldCoresOnly' は未対応なので黙って無償召喚せず例外で止まる")
    assert(s.players.p1.field.spirits.length === 0, "召喚されていない")
}

console.log("=== 5. BS21-073 バーニングフォース（Q25175）：【連鎖：紫】の召喚はコストを支払う ===")
{
    const s = game("p1771-bs21-073-short")
    put(s, "p1", PURPLE_SPIRIT, 1)
    s.players.p1.hand = [BURNING_FORCE]
    s.players.p1.trashCards = [COST7_SPIRIT]
    s.players.p1.reserve = 11 // マジック5 + 残り6＋場1＝7（コスト7＋維持1＝8に1足りない）
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `バーニングフォース使用 (${err})`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === COST7_SPIRIT), "コアが足りないとトラッシュのコスト7は召喚できない")
    assert(s.players.p1.trashCards.includes(COST7_SPIRIT), "トラッシュに残る")
}
{
    const s = game("p1771-bs21-073-ok")
    put(s, "p1", PURPLE_SPIRIT, 1)
    s.players.p1.hand = [BURNING_FORCE]
    s.players.p1.trashCards = [COST7_SPIRIT]
    s.players.p1.reserve = 13 // マジック5 + コスト7 + 維持1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `バーニングフォース使用 (${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === COST7_SPIRIT), "コアが足りればコスト7＋維持1を払って召喚できる")
    assert(s.players.p1.reserve === 0, `残りリザーブ0 (actual=${s.players.p1.reserve})`)
}

console.log("=== 6. BS22-080 フェーズチェンジ（Q25224）：【連鎖：紫】の召喚はコストを支払う ===")
{
    const s = game("p1771-bs22-080-short")
    put(s, "p1", PURPLE_SPIRIT, 1)
    put(s, "p2", SPIRIT_COST1, 1)
    s.players.p1.hand = [PHASE_CHANGE]
    s.players.p1.trashCards = [COST8_SPIRIT]
    s.players.p1.reserve = 10 // マジック3（紫軽減1）+ 残り7＋場1＝8（コスト8＋維持1＝9に1足りない）
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `フェーズチェンジ使用 (${err})`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === COST8_SPIRIT), "コアが足りないとトラッシュのコスト8は召喚できない")
    assert(s.players.p1.trashCards.includes(COST8_SPIRIT), "トラッシュに残る")
}
{
    const s = game("p1771-bs22-080-ok")
    put(s, "p1", PURPLE_SPIRIT, 1)
    put(s, "p2", SPIRIT_COST1, 1) // ギガ召喚時破壊の対象を相手側へ逃がす
    s.players.p1.hand = [PHASE_CHANGE]
    s.players.p1.trashCards = [COST8_SPIRIT]
    s.players.p1.reserve = 12 // マジック3（紫軽減1）+ コスト8 + 維持1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `フェーズチェンジ使用 (${err})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === COST8_SPIRIT), "コアが足りればコスト8＋維持1を払って召喚できる")
    assert(s.players.p1.reserve === 0, `残りリザーブ0 (actual=${s.players.p1.reserve})`)
}

console.log("=== 7. BS35-039 己械人アイベリクセン -機獣モード-（Q5803）：破壊時召喚はコストを支払う ===")
{
    const s = game("p1771-bs35-039-short")
    const beast = put(s, "p1", AIBELIKSEN_BEAST, 2) // Lv2
    s.players.p1.hand = [AIBELIKSEN]
    s.players.p1.reserve = 1 // 破壊で2コア戻っても計3（コスト4＋維持1＝5に足りない）
    destroySpirit(s, "p1", beast.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === AIBELIKSEN), "コアが足りないと破壊時効果でアイベリクセンを召喚できない")
    assert(s.players.p1.hand.includes(AIBELIKSEN), "手札に残る")
}
{
    const s = game("p1771-bs35-039-ok")
    const beast = put(s, "p1", AIBELIKSEN_BEAST, 2) // Lv2
    s.players.p1.hand = [AIBELIKSEN]
    s.players.p1.reserve = 5 // コスト＋維持コアが足りる
    destroySpirit(s, "p1", beast.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === AIBELIKSEN), "コアが足りればコストを払って召喚できる")
    assert(s.players.p1.reserve < 5, `コスト＋維持コアが消費された (actual=${s.players.p1.reserve})`)
}

console.log("すべてのチェックに合格しました 🎉（part1771）")
