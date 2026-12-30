// smoke パート2265（BS50-gw02 10枚：BS50-052・056・058・065・069・076・077・085・087・088。docs/design/BS50_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { Color, EffectDef } from "../../server/src/type"
import { symbolUnitsForInstance } from "../../shared/rules/symbols"
import { canBlock } from "../../shared/block"
import { braveCostAsFor } from "../../shared/rules/constraints"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const POSEIDON = "BS47-X09" // 創界神ポセイドン（青・創界神）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・創界神）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神）
const YELLOW_SAGA = "BS48-082" // 神星杖ゴッドスタッフ（黄1色・神話ブレイヴ）
const BLUE_SAGA = "BS48-083" // 神海三叉槍トリアイナ・ギガ（青・神話ブレイヴ）
const LIGHT_C6 = "BS47-008" // 天星12宮 炎星竜サジタリアス・ドラゴン（赤・コスト6・光導）
const LIGHT_C3 = "BS47-027" // 天星12宮 樹星獣セフィロ・シープ（緑・コスト3・光導）

const C_052 = "BS50-052" // ゴッドシーカー おんみょ～フーリン
const C_056 = "BS50-056" // ウプウ・アウト
const C_058 = "BS50-058" // ろくろネックガール
const C_065 = "BS50-065" // 神海賊ネズミーカ
const C_069 = "BS50-069" // クンツァイト・ゴレム
const C_076 = "BS50-076" // 陽天懐剣フェデク・ダガー
const C_077 = "BS50-077" // 獅神魔銃レオ・ブラスター
const C_085 = "BS50-085" // アドベントスター
const C_087 = "BS50-087" // ロックシュート
const C_088 = "BS50-088" // 苦無ノ驟雨

// 未実装の創界神・ゴッドシーカーおよび検証用ダミーカード
const D_TSUKUYOMI = "ZTEST2265-GW-TSUKUYOMI"
const D_ANUBIS = "ZTEST2265-GW-ANUBIS"
const D_OVILA = "ZTEST2265-SP-OVILA"
const D_ONMYO = "ZTEST2265-SP-ONMYO"
const D_TENWATARI_P = "ZTEST2265-SP-TENWATARI-P"
const D_SOJUU_C3 = "ZTEST2265-SP-SOJUU3"
const D_ZOHEI_C4 = "ZTEST2265-SP-ZOHEI4"
const D_ZOHEI_C7 = "ZTEST2265-SP-ZOHEI7"
const D_TSUMETORI = "ZTEST2265-SP-TSUMETORI"
const D_IMMUNE_SP = "ZTEST2265-SP-IMMUNE"
const D_HARMOR_G = "ZTEST2265-SP-HARMOR-G"
const D_ONDESTROY_SP = "ZTEST2265-SP-ONDESTROY"
const D_CHIRYU = "ZTEST2265-SP-CHIRYU"
const D_YOKAI_C3_SUMMON = "ZTEST2265-SP-YOKAI3"
const D_KOUDOU_C6_SUMMON = "ZTEST2265-SP-KOUDOU6"
const D_KOUDOU_C8 = "ZTEST2265-SP-KOUDOU8"
const D_NON_KOUDOU_C6 = "ZTEST2265-SP-NONKOUDOU6"
const D_LIGHT_C5 = "ZTEST2265-SP-LIGHT5"
const D_MAGIC_Y = "ZTEST2265-MG-YELLOW"
const D_HOST_C5 = "ZTEST2265-SP-HOST5"

const DUMMY_IDS = [
    D_TSUKUYOMI,
    D_ANUBIS,
    D_OVILA,
    D_ONMYO,
    D_TENWATARI_P,
    D_SOJUU_C3,
    D_ZOHEI_C4,
    D_ZOHEI_C7,
    D_TSUMETORI,
    D_IMMUNE_SP,
    D_HARMOR_G,
    D_ONDESTROY_SP,
    D_CHIRYU,
    D_YOKAI_C3_SUMMON,
    D_KOUDOU_C6_SUMMON,
    D_KOUDOU_C8,
    D_NON_KOUDOU_C6,
    D_LIGHT_C5,
    D_MAGIC_Y,
    D_HOST_C5,
]

function regGw(cardId: string, name: string, color: Color, family: string[], oracleTargets: { cardType: "spirit"; family: string }[] = []): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: [color],
        cost: 2,
        reduction: [],
        family: ["創界神", ...family],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 5, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        oracle: { targets: oracleTargets, limit: null },
        effects: [],
    })
}

function regSp(
    cardId: string,
    name: string,
    color: Color,
    cost: number,
    bp: number,
    family: string[],
    effects: EffectDef[] = [],
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp },
            { level: 2, cores: 2, bp: bp + 2000 },
            { level: 3, cores: 4, bp: bp + 4000 },
        ],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    })
}

function registerTestCards(): void {
    regGw(D_TSUKUYOMI, "創界神ツクヨミ", "purple", ["アマハラ"])
    regGw(D_ANUBIS, "創界神アヌビス", "red", ["エジット"])
    regSp(D_OVILA, "ゴッドシーカー 冥神官オヴィラ", "red", 3, 2000, ["地竜"], [
        {
            id: `${D_OVILA}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 3 },
                    { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                ],
            },
        },
    ])
    regSp(D_ONMYO, "ゴッドシーカー 陰陽式鬼", "purple", 3, 2000, ["妖戒"], [
        {
            id: `${D_ONMYO}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 3 },
                    { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                ],
            },
        },
    ])
    regSp(D_TENWATARI_P, "テスト天渡紫", "purple", 3, 3000, ["天渡"])
    regSp(D_SOJUU_C3, "テスト想獣コスト3", "yellow", 3, 3000, ["想獣"])
    regSp(D_ZOHEI_C4, "テスト造兵コスト4", "blue", 4, 4000, ["造兵"])
    regSp(D_ZOHEI_C7, "テスト造兵コスト7", "blue", 7, 7000, ["造兵"])
    regSp(D_TSUMETORI, "テスト爪鳥", "green", 4, 4000, ["爪鳥"])
    regSp(D_IMMUNE_SP, "テスト効果耐性", "white", 4, 4000, ["武装"], [
        {
            id: `${D_IMMUNE_SP}-e1`,
            kind: "constraint",
            levels: [1, 2, 3],
            constraint: { type: "immuneToEffects", from: "opponent" },
        },
    ])
    regSp(D_HARMOR_G, "テスト重装甲緑", "white", 4, 4000, ["武装"], [
        {
            id: `${D_HARMOR_G}-e1`,
            kind: "keyword",
            keyword: "heavyArmor",
            levels: [1, 2, 3],
            colors: ["green"],
        },
    ])
    regSp(D_ONDESTROY_SP, "テスト破壊時ドロー", "red", 3, 4000, ["古竜"], [
        {
            id: `${D_ONDESTROY_SP}-e1`,
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ])
    regSp(D_CHIRYU, "テスト地竜", "red", 3, 3000, ["地竜"])
    regSp(D_YOKAI_C3_SUMMON, "テスト妖戒召喚時ドロー", "purple", 3, 3000, ["妖戒"], [
        {
            id: `${D_YOKAI_C3_SUMMON}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ])
    regSp(D_KOUDOU_C6_SUMMON, "テスト光導6召喚時ドロー", "red", 6, 6000, ["光導"], [
        {
            id: `${D_KOUDOU_C6_SUMMON}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ])
    regSp(D_KOUDOU_C8, "テスト光導8", "red", 8, 8000, ["光導"])
    regSp(D_NON_KOUDOU_C6, "テスト非光導6", "white", 6, 6000, ["武装"])
    regSp(D_LIGHT_C5, "テスト光導5", "white", 5, 5000, ["光導"])
    regSp(D_HOST_C5, "テスト合体元5", "white", 5, 5000, ["武装"])
    CARD_DB.set(D_MAGIC_Y, {
        cardId: D_MAGIC_Y,
        name: "テスト黄マジック",
        type: "magic",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

function unregisterTestCards(): void {
    for (const id of DUMMY_IDS) CARD_DB.delete(id)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const br = createInstance(braveCardId, s.turn, 1)
    s.players[pid].field.spirits.push(br)
    refreshLevelAsOverrides(s)
    const err = handleAction(s, pid, { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: host.instanceId })
    if (err !== null) throw new Error(`combineBrave(${braveCardId} -> ${host.cardId}) failed: ${err}`)
    return br
}

function drainChoices(s: GameState, accept = true): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (!accept && c.optional && c.kind !== "option") {
            assert(handleAction(s, c.pid, { type: "resolveChoice" }) === null, "optional辞退")
        } else if (c.orderPick) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", order: c.orderPick.keys }) === null, "order選択")
        } else if (c.kind === "option" && c.options && c.options.length > 0) {
            if (!accept && c.optional && c.options.length === 1) {
                assert(handleAction(s, c.pid, { type: "resolveChoice" }) === null, "option辞退")
            } else {
                const opt = accept ? c.options[0]! : c.options[c.options.length - 1]!
                assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt }) === null, `option選択(${opt})`)
            }
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }) === null, "card選択")
        } else if (c.candidates && c.candidates.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "target選択")
        } else {
            break
        }
    }
}

registerTestCards()
try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(C_052).name === "ゴッドシーカー おんみょ～フーリン" && getCard(C_052).type === "spirit", "BS50-052")
        assert(getCard(C_056).name === "ウプウ・アウト" && getCard(C_056).type === "spirit", "BS50-056")
        assert(getCard(C_058).name === "ろくろネックガール" && getCard(C_058).type === "spirit", "BS50-058")
        assert(getCard(C_065).name === "神海賊ネズミーカ" && getCard(C_065).type === "spirit", "BS50-065")
        assert(getCard(C_069).name === "クンツァイト・ゴレム" && getCard(C_069).type === "spirit", "BS50-069")
        assert(getCard(C_076).name === "陽天懐剣フェデク・ダガー" && getCard(C_076).type === "brave" && getCard(C_076).braveKind === "saga", "BS50-076")
        assert(getCard(C_077).name === "獅神魔銃レオ・ブラスター" && getCard(C_077).type === "brave" && getCard(C_077).braveKind === "saga", "BS50-077")
        assert(getCard(C_085).name === "アドベントスター" && getCard(C_085).type === "magic", "BS50-085")
        assert(getCard(C_087).name === "ロックシュート" && getCard(C_087).type === "magic", "BS50-087")
        assert(getCard(C_088).name === "苦無ノ驟雨" && getCard(C_088).type === "magic", "BS50-088")
        assert(getCard(POSEIDON).name === "創界神ポセイドン", "POSEIDON")
        assert(getCard(ARTEMIS).name === "創界神アルテミス", "ARTEMIS")
        assert(getCard(APOLLON).name === "創界神アポローン", "APOLLON")
        assert(getCard(LIGHT_C6).name === "天星12宮 炎星竜サジタリアス・ドラゴン" && getCard(LIGHT_C6).cost === 6, "LIGHT_C6")
    }

    console.log("=== 1. BS50-052（e1 召喚時2枠回収・同名ターン1回・辞退で非消費 / e2 メインステップ紫シンボル+2） ===")
    {
        // 辞退しても回数を消費せず、2体目でオープンして回収できる
        const s = game("bs50-052-decline", true)
        s.players.p1.hand = [C_052, C_052]
        s.players.p1.deck.unshift(D_TSUKUYOMI, D_TENWATARI_P, VANILLA)
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "052 1体目召喚")
        assert(s.pendingChoice !== null && s.pendingChoice.optional === true, "052-e1 オープン任意確認")
        assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "052-e1 1体目辞退")
        assert(s.players.p1.trashCards.length === 0, "052-e1 辞退でオープンしない")

        // 2体目でオープン→ツクヨミと天渡紫を回収・残り破棄
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "052 2体目召喚")
        assert(s.pendingChoice?.kind === "option", "052-e1 辞退後は2体目でも聞かれる")
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "052-e1 2体目承諾")
        drainChoices(s, true)
        assert(s.players.p1.hand.includes(D_TSUKUYOMI) && s.players.p1.hand.includes(D_TENWATARI_P), "052-e1 2枠回収")
        assert(s.players.p1.trashCards.includes(VANILLA), "052-e1 残り破棄")

        // 同ターン3体目は同名ターン1回制限で発火しない
        s.players.p1.hand.push(C_052)
        assert(handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1 }) === null, "052 3体目召喚")
        assert(s.pendingChoice === null, "052-e1 同名ターン1回で3体目は不発")

        // e2: メインステップで紫シンボル2つ追加、アタックステップでは消える
        const sp = s.players.p1.field.spirits[0]!
        const symsMain = symbolUnitsForInstance(sp).flat()
        assert(symsMain.filter((c) => c === "purple").length === 2, `052-e2 メイン紫2つ（実際=${symsMain.join(",")}）`)
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const symsAtk = symbolUnitsForInstance(sp).flat()
        assert(symsAtk.filter((c) => c === "purple").length === 0, `052-e2 アタックでは紫0（実際=${symsAtk.join(",")}）`)
    }

    console.log("=== 2. BS50-056（e1 アタック時無償召喚+ドロー / e2 コア0不可 / e3 合体中Lv3バウンス） ===")
    {
        const s = game("bs50-056")
        const sp = putSpirit(s, "p1", C_056, 3)
        combineBrave(s, "p1", sp, C_076)
        s.players.p1.hand = [D_SOJUU_C3]
        const oppLv1 = putSpirit(s, "p2", VANILLA, 1)
        const handBefore = s.players.p1.hand.length
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "056 アタック")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_SOJUU_C3), "056-e1 想獣コスト4以下無償召喚")
        assert(s.players.p1.hand.length === handBefore, "056-e1 召喚1枚減・ドロー1枚増で手札枚数維持")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLv1.instanceId) && s.players.p2.hand.includes(VANILLA), "056-e3 合体中Lv3で相手Lv1スピリット手札戻し")

        // e2: コア0個にできない（自分のリザーブへの移動で最後の1個が残る）
        const s2 = game("bs50-056-e2")
        const sp2 = putSpirit(s2, "p1", C_056, 1)
        const err = handleAction(s2, "p1", { type: "moveCore", instanceId: sp2.instanceId, direction: "remove", confirmDeplete: true })
        assert(err !== null && sp2.cores === 1, "056-e2 コアを0個にできない")
    }

    console.log("=== 3. BS50-058（e1 召喚時神話ブレイヴ無償召喚→紫/黄マジック回収 / e2 合体中Lv2ブロック不可） ===")
    {
        const s = game("bs50-058")
        s.players.p1.hand = [C_058, C_076]
        s.players.p1.trashCards = [D_MAGIC_Y]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "058 召喚")
        const sp = s.players.p1.field.spirits.find((x) => x.cardId === C_058)!
        assert((sp.braveRefs ?? []).length > 0 || s.players.p1.field.spirits.some((x) => x.cardId === C_076), "058-e1 神話ブレイヴ無償召喚")
        assert(s.players.p1.hand.includes(D_MAGIC_Y), "058-e1 紫/黄マジック回収")

        // e2: 合体中Lv2で相手Lv2スピリットからブロックされない・Lv1にはブロックされる
        const s2 = game("bs50-058-e2")
        const sp2 = putSpirit(s2, "p1", C_058, 2)
        combineBrave(s2, "p1", sp2, C_076)
        const oppLv1 = putSpirit(s2, "p2", D_HOST_C5, 1)
        const oppLv2 = putSpirit(s2, "p2", D_HOST_C5, 2)
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "058 アタック")
        assert(canBlock(s2, "p2", oppLv2, "p1", sp2) !== null, "058-e2 相手Lv2からはブロックされない")
        assert(canBlock(s2, "p2", oppLv1, "p1", sp2) === null, "058-e2 相手Lv1からはブロックされる")
    }

    console.log("=== 4. BS50-065（e1 創界神ポセイドンの効果でトラッシュに置かれたとき無償召喚：動く/動かない / e2 アタック時2枚破棄+シンボル0） ===")
    {
        // 動く場面: 創界神ポセイドンの《神託》でデッキからトラッシュに置かれ、コストを支払わずに召喚
        const s1 = game("bs50-065-ok", true)
        s1.players.p1.hand = [POSEIDON]
        s1.players.p1.deck.unshift(C_065, VANILLA, VANILLA)
        const reserveBefore = s1.players.p1.reserve
        assert(handleAction(s1, "p1", { type: "setNexus", handIndex: 0 }) === null, "ポセイドン配置")
        assert(s1.pendingChoice?.kind === "option", "ポセイドン配置時《神託》確認")
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) === null, "《神託》承諾")
        assert(s1.pendingChoice?.kind === "option", "065-e1 無償召喚の任意確認")
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! }) === null, "065-e1 無償召喚を承諾")
        drainChoices(s1, true)
        assert(s1.players.p1.field.spirits.some((x) => x.cardId === C_065), "065-e1 ポセイドン神託落ちから無償召喚")
        // ポセイドン配置コスト2 + 065維持コア1（召喚コスト0）
        assert(s1.players.p1.reserve === reserveBefore - 2 - 1, `065-e1 コスト0で召喚（リザーブ=${s1.players.p1.reserve}）`)

        // 動かない場面1: 辞退するとトラッシュに残る
        const s1b = game("bs50-065-decline", true)
        s1b.players.p1.hand = [POSEIDON]
        s1b.players.p1.deck.unshift(C_065, VANILLA, VANILLA)
        assert(handleAction(s1b, "p1", { type: "setNexus", handIndex: 0 }) === null, "ポセイドン配置(辞退)")
        assert(handleAction(s1b, "p1", { type: "resolveChoice", option: s1b.pendingChoice!.options![0]! }) === null, "《神託》承諾(辞退)")
        assert(s1b.pendingChoice?.kind === "option", "065-e1 確認待ち(辞退)")
        if (s1b.pendingChoice!.optional && s1b.pendingChoice!.options!.length === 1) {
            assert(handleAction(s1b, "p1", { type: "resolveChoice" }) === null, "065-e1 辞退")
        } else {
            const declineOpt = s1b.pendingChoice!.options![s1b.pendingChoice!.options!.length - 1]!
            assert(handleAction(s1b, "p1", { type: "resolveChoice", option: declineOpt }) === null, "065-e1 辞退")
        }
        assert(!s1b.players.p1.field.spirits.some((x) => x.cardId === C_065) && s1b.players.p1.trashCards.includes(C_065), "065-e1 辞退時はトラッシュに残る")

        // 動かない場面2: 別名の創界神（アポローン）の《神託》で落ちても召喚できない
        const s1c = game("bs50-065-other-gw", true)
        s1c.players.p1.hand = [APOLLON]
        s1c.players.p1.deck.unshift(C_065, VANILLA, VANILLA)
        assert(handleAction(s1c, "p1", { type: "setNexus", handIndex: 0 }) === null, "アポローン配置")
        assert(handleAction(s1c, "p1", { type: "resolveChoice", option: s1c.pendingChoice!.options![0]! }) === null, "アポローン《神託》承諾")
        assert(s1c.pendingChoice === null, "065-e1 別名の創界神では不発")
        assert(!s1c.players.p1.field.spirits.some((x) => x.cardId === C_065) && s1c.players.p1.trashCards.includes(C_065), "065-e1 別名創界神ではトラッシュのまま")

        // e2: アタック時に相手デッキ2枚破棄＋シンボル0
        const s2 = game("bs50-065-e2")
        const sp = putSpirit(s2, "p1", C_065, 1)
        const oppDeckBefore = s2.players.p2.deck.length
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "065 アタック")
        assert(s2.players.p2.deck.length === oppDeckBefore - 2, "065-e2 相手デッキ2枚破棄")
        assert(symbolUnitsForInstance(sp).flat().length === 0, "065-e2 アタック中シンボル0")
    }

    console.log("=== 5. BS50-069（e1 手札から《煌臨》 / e2a 煌臨時・e2b アタック時：神話ブレイヴ数ぶん相手創界神コアボイド→造兵コスト6以下1コスト召喚） ===")
    {
        const s = game("bs50-069")
        enableSoulCore(s)
        const base = putSpirit(s, "p1", D_ZOHEI_C4, 2)
        const gwOwn = putGw(s, "p1", POSEIDON, 1)
        combineBrave(s, "p1", gwOwn, BLUE_SAGA)
        const gwOpp = putGw(s, "p2", APOLLON, 3)
        s.players.p1.hand = [C_069]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const attacker = putSpirit(s, "p1", VANILLA, 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "別スピリットアタックでフラッシュへ")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
        assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "069-e1 手札から《煌臨》")
        assert(gwOpp.cores === 2, `069-e2a 煌臨時: 神話ブレイヴ1つで相手創界神コア1個ボイド（実際=${gwOpp.cores}）`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_ZOHEI_C4), "069-e2a 煌臨時: 造兵コスト4煌臨元を1コスト召喚")

        // e2b: アタック時（条件に合わない造兵コスト7の煌臨元しか無いときは召喚されない）
        const s2 = game("bs50-069-e2b")
        const sp69 = putSpirit(s2, "p1", C_069, 1)
        sp69.kourinOrigins = [D_ZOHEI_C7]
        const gwOwn2 = putGw(s2, "p1", POSEIDON, 1)
        combineBrave(s2, "p1", gwOwn2, BLUE_SAGA)
        const gwOpp2 = putGw(s2, "p2", APOLLON, 3)
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: sp69.instanceId }) === null, "069 アタック")
        assert(gwOpp2.cores === 2, `069-e2b アタック時: 相手創界神コア1個ボイド（実際=${gwOpp2.cores}）`)
        assert(!s2.players.p1.field.spirits.some((x) => x.cardId === D_ZOHEI_C7) && sp69.kourinOrigins.includes(D_ZOHEI_C7), "069-e2b コスト7造兵は対象外で召喚されない")
    }

    console.log("=== 6. BS50-076（e1 合体中コスト0 / e2 疲労・重装甲以外貫通 / e3 ネクサス合体中【神域】重複不可） ===")
    {
        // e1 + e2: コスト0化＆効果耐性を貫通して疲労、重装甲：緑には防がれる
        const s1 = game("bs50-076-e1e2")
        const host = putSpirit(s1, "p1", D_HOST_C5, 1)
        const br = combineBrave(s1, "p1", host, C_076)
        assert(braveCostAsFor(s1, "p1", br, host) === 0, `076-e1 合体中ブレイヴコスト0（実際=${braveCostAsFor(s1, "p1", br, host)}）`)
        const oppImmune = putSpirit(s1, "p2", D_IMMUNE_SP, 1)
        assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s1, "p1", { type: "attack", instanceId: host.instanceId }) === null, "076 合体アタック(効果耐性貫通)")
        assert(oppImmune.isRested === true, "076-e2 「効果を受けない」を貫通して疲労させる")

        const s1b = game("bs50-076-harmor")
        const hostB = putSpirit(s1b, "p1", D_HOST_C5, 1)
        combineBrave(s1b, "p1", hostB, C_076)
        const oppArmor = putSpirit(s1b, "p2", D_HARMOR_G, 1)
        assert(handleAction(s1b, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s1b, "p1", { type: "attack", instanceId: hostB.instanceId }) === null, "076 合体アタック(重装甲：緑)")
        assert(oppArmor.isRested === false, "076-e2 【重装甲：緑】では防がれる")

        // e3: 2つ合体していても重複しない（+1のみ）
        const s2 = game("bs50-076-e3")
        const gw1 = putGw(s2, "p1", POSEIDON, 4)
        const gw2 = putGw(s2, "p1", APOLLON, 4)
        combineBrave(s2, "p1", gw1, C_076)
        combineBrave(s2, "p1", gw2, C_076)
        const bird = putSpirit(s2, "p1", D_TSUMETORI, 1)
        const resBefore = s2.players.p1.reserve
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: bird.instanceId }) === null, "爪鳥アタック")
        assert(s2.players.p1.reserve === resBefore + 1, `076-e3 【神域】重複せず+1のみ（実際=${s2.players.p1.reserve - resBefore}）`)
    }

    console.log("=== 7. BS50-077（e1 合体アタック時BP以下バウンス / e2 【神域】：動く場面と動かない場面） ===")
    {
        // e1: スピリット合体中アタック時、合体スピリットBP以下の相手スピリットを手札戻し
        const s1 = game("bs50-077-e1")
        const host = putSpirit(s1, "p1", D_HOST_C5, 1) // BP 5000 + 4000 = 9000
        combineBrave(s1, "p1", host, C_077)
        const opp = putSpirit(s1, "p2", D_KOUDOU_C8, 1) // BP 8000 <= 9000
        assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s1, "p1", { type: "attack", instanceId: host.instanceId }) === null, "077 合体アタック")
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId) && s1.players.p2.hand.includes(D_KOUDOU_C8), "077-e1 BP以下を手札戻し")

        // e2 動く場面: 白創界神合体中、アタックステップでコスト5以下自分スピリット疲労→光導・本来のコスト6以上回復（ターン1回）
        const s2 = game("bs50-077-e2-ok")
        const gwW = putGw(s2, "p1", ARTEMIS, 1)
        combineBrave(s2, "p1", gwW, C_077)
        const small1 = putSpirit(s2, "p1", LIGHT_C3, 1) // コスト3（5以下）
        const small2 = putSpirit(s2, "p1", LIGHT_C3, 1) // 2回目の疲労用
        const bigKoudou = putSpirit(s2, "p1", LIGHT_C6, 1) // 光導・本来のコスト6
        bigKoudou.isRested = true
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: small1.instanceId }) === null, "コスト3アタック（疲労）")
        assert(!bigKoudou.isRested, "077-e2 動く: 光導・本来のコスト6以上が回復")
        // ターン2回目は発動しない
        bigKoudou.isRested = true
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2 パス")
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1 パス")
        assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "p2 ライフ受け")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: small2.instanceId }) === null, "2体目のコスト3アタック（疲労）")
        assert(bigKoudou.isRested === true, "077-e2 動かない: ターン2回目は回復しない")

        // e2 動かない場面1: 疲労したのがコスト6スピリットだと不発
        const s2b = game("bs50-077-e2-cost6-exhaust")
        const gwWb = putGw(s2b, "p1", ARTEMIS, 1)
        combineBrave(s2b, "p1", gwWb, C_077)
        const cost6Attacker = putSpirit(s2b, "p1", D_NON_KOUDOU_C6, 1) // コスト6
        const bigKoudouB = putSpirit(s2b, "p1", LIGHT_C6, 1)
        bigKoudouB.isRested = true
        assert(handleAction(s2b, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2b, "p1", { type: "attack", instanceId: cost6Attacker.instanceId }) === null, "コスト6アタック")
        assert(bigKoudouB.isRested === true, "077-e2 動かない: コスト6スピリットの疲労では回復しない")

        // e2 動かない場面2: 条件に合わないスピリット（光導コスト5／非光導コスト6）しか無いと回復しない
        const s2c = game("bs50-077-e2-nomatch")
        const gwWc = putGw(s2c, "p1", ARTEMIS, 1)
        combineBrave(s2c, "p1", gwWc, C_077)
        const smallC = putSpirit(s2c, "p1", LIGHT_C3, 1)
        const koudou5 = putSpirit(s2c, "p1", D_LIGHT_C5, 1)
        const nonKoudou6 = putSpirit(s2c, "p1", D_NON_KOUDOU_C6, 1)
        koudou5.isRested = true
        nonKoudou6.isRested = true
        assert(handleAction(s2c, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2c, "p1", { type: "attack", instanceId: smallC.instanceId }) === null, "コスト3アタック(対象外のみ)")
        assert(koudou5.isRested === true && nonKoudou6.isRested === true, "077-e2 動かない: 本来のコスト5以下や非光導は回復しない")
    }

    console.log("=== 8. BS50-085（e1 6色軽減 / e2 トラッシュ完全耐性 / e3a メインステップ不可 / e3b フラッシュ無償召喚・召喚時&神託不発） ===")
    {
        const s = game("bs50-085")
        s.players.p1.hand = [C_085, D_KOUDOU_C6_SUMMON]
        // 軽減確認用：白スピリット2体で2軽減（コスト4→2）
        putSpirit(s, "p1", D_HOST_C5, 1)
        putSpirit(s, "p1", D_HOST_C5, 1)
        // 《神託》対象が光導スピリットの創界神を置く
        const gwOracle = putGw(s, "p1", D_TSUKUYOMI, 0)
        CARD_DB.get(D_TSUKUYOMI)!.oracle = { targets: [{ cardType: "spirit", family: "光導" }], limit: null }

        // e3a: メインステップでは使えない
        const errMain = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(errMain !== null, "085-e3a メインステップでは使えない")

        // アタックステップのフラッシュで使用
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const atk = putSpirit(s, "p1", VANILLA, 1)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
        const resBefore = s.players.p1.reserve
        const handBefore = s.players.p1.hand.length
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "085-e3b フラッシュ使用")
        assert(s.players.p1.reserve === resBefore - 2 - 1, `085-e1 白シンボル2つで2軽減し支払2+維持コア1（実際消費=${resBefore - s.players.p1.reserve}）`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_KOUDOU_C6_SUMMON), "085-e3b 光導コスト6無償召喚")
        assert(s.players.p1.hand.length === handBefore - 2, "085-e3b 召喚時ドローが発揮しない")
        assert(gwOracle.cores === 0, "085-e3b 《神託》が発揮しない")
        assert(s.players.p1.trashCards.includes(C_085), "085 トラッシュへ")

        // e2: トラッシュにあるこのカードは一切の効果を受けない（回収できない）
        const s2 = game("bs50-085-e2")
        s2.players.p1.trashCards = [C_085]
        s2.players.p1.hand = [C_058, C_076]
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "085-e2 確認用")
        assert(s2.players.p1.trashCards.includes(C_085), "085-e2 トラッシュで効果を受けない")
        CARD_DB.get(D_TSUKUYOMI)!.oracle = { targets: [], limit: null }
    }

    console.log("=== 9. BS50-087（e1 オヴィラオープン回収 / e2 アヌビス神託回収 / e3 フラッシュ：払う・払わない・コア無し） ===")
    {
        // e1: ゴッドシーカー 冥神官オヴィラのオープンで手札回収＋創界神コア+1
        const s1 = game("bs50-087-e1")
        const gw1 = putGw(s1, "p1", D_ANUBIS, 0)
        s1.players.p1.hand = [D_OVILA]
        s1.players.p1.deck.unshift(C_087, VANILLA, VANILLA)
        assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "オヴィラ召喚")
        assert(s1.players.p1.hand.includes(C_087) && gw1.cores === 1, "087-e1 オープン回収+創界神コア+1")

        // e2: 創界神アヌビスの《神託》でトラッシュに置かれたとき手札回収＋創界神コア+1
        const s2 = game("bs50-087-e2")
        s2.players.p1.hand = [D_ANUBIS]
        s2.players.p1.deck.unshift(C_087, VANILLA, VANILLA)
        assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "アヌビス配置")
        const gw2 = s2.players.p1.field.grandwalkers.find((n) => n.cardId === D_ANUBIS)!
        assert(s2.players.p1.hand.includes(C_087) && gw2.cores === 1, "087-e2 アヌビス神託落ち回収+創界神コア+1")

        // e3 払う場面: 対話ありでモード2（アヌビスのコア1個ボイド）を選び、破壊時ドロー持ちの相手スピリット（BP4000、地竜1枚で上限5000）を破壊→破壊時効果発揮しない
        const s3Pay = game("bs50-087-e3-pay", true)
        const gwPay = putGw(s3Pay, "p1", D_ANUBIS, 2)
        s3Pay.players.p1.trashCards = [D_CHIRYU]
        s3Pay.players.p1.hand = [C_087]
        const oppDrawSp = putSpirit(s3Pay, "p2", D_ONDESTROY_SP, 1) // BP 4000
        const oppHandBefore = s3Pay.players.p2.hand.length
        const errPay = handleAction(s3Pay, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(errPay === null, `087 フラッシュ使用(払う)（err=${errPay}）`)
        assert(s3Pay.pendingChoice?.kind === "option" && s3Pay.pendingChoice.options?.length === 2, `087-e3 破壊前に払う・払わないの選択が出る（実際=${JSON.stringify(s3Pay.pendingChoice?.options)}）`)
        const payOpt = s3Pay.pendingChoice!.options![1]!
        assert(handleAction(s3Pay, "p1", { type: "resolveChoice", option: payOpt }) === null, "087-e3 払うモードを選択")
        drainChoices(s3Pay, true)
        assert(gwPay.cores === 1, `087-e3(払う) アヌビスのコア1個消費（実際=${gwPay.cores}）`)
        assert(!s3Pay.players.p2.field.spirits.some((x) => x.instanceId === oppDrawSp.instanceId), "087-e3(払う) 相手スピリット破壊")
        assert(s3Pay.players.p2.hand.length === oppHandBefore, "087-e3(払う) 破壊したスピリットの効果が発揮されない")

        // e3 払わない場面: モード0を選び、アヌビスのコアは減らず破壊時ドローが発揮する
        const s3NoPay = game("bs50-087-e3-nopay", true)
        const gwNoPay = putGw(s3NoPay, "p1", D_ANUBIS, 2)
        s3NoPay.players.p1.trashCards = [D_CHIRYU]
        s3NoPay.players.p1.hand = [C_087]
        const oppDrawSp2 = putSpirit(s3NoPay, "p2", D_ONDESTROY_SP, 1)
        const oppHandBefore2 = s3NoPay.players.p2.hand.length
        assert(handleAction(s3NoPay, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "087 フラッシュ使用(払わない)")
        assert(s3NoPay.pendingChoice?.kind === "option" && s3NoPay.pendingChoice.options?.length === 2, "087-e3 モード選択(払わない)")
        const noPayOpt = s3NoPay.pendingChoice!.options![0]!
        assert(handleAction(s3NoPay, "p1", { type: "resolveChoice", option: noPayOpt }) === null, "087-e3 払わないモードを選択")
        drainChoices(s3NoPay, true)
        assert(gwNoPay.cores === 2, "087-e3(払わない) アヌビスのコアは減らない")
        assert(!s3NoPay.players.p2.field.spirits.some((x) => x.instanceId === oppDrawSp2.instanceId), "087-e3(払わない) 相手スピリット破壊")
        assert(s3NoPay.players.p2.hand.length === oppHandBefore2 + 1, "087-e3(払わない) 破壊時ドローが発揮する")

        // e3 動かない場面1: アヌビスにコア0個なら払う選択は出ず、通常破壊のみ（破壊時ドローは発揮）
        const s3NoCore = game("bs50-087-e3-nocore", true)
        putGw(s3NoCore, "p1", D_ANUBIS, 0)
        s3NoCore.players.p1.trashCards = [D_CHIRYU]
        s3NoCore.players.p1.hand = [C_087]
        const oppNoCore = putSpirit(s3NoCore, "p2", D_ONDESTROY_SP, 1)
        const oppHandBefore3 = s3NoCore.players.p2.hand.length
        assert(handleAction(s3NoCore, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "087 フラッシュ使用(コア0)")
        assert(s3NoCore.pendingChoice?.kind !== "option", "087-e3 アヌビスコア0なら払う・払わないの選択は出ない")
        drainChoices(s3NoCore, true)
        assert(!s3NoCore.players.p2.field.spirits.some((x) => x.instanceId === oppNoCore.instanceId), "087-e3(コア0) 通常破壊は成立")
        assert(s3NoCore.players.p2.hand.length === oppHandBefore3 + 1, "087-e3(コア0) 破壊時ドローは止まらない")

        // e3 動かない場面2: トラッシュ地竜0枚でBP4000しかいないと破壊されない
        const s3NoTarget = game("bs50-087-e3-notarget", true)
        putGw(s3NoTarget, "p1", D_ANUBIS, 2)
        s3NoTarget.players.p1.hand = [C_087]
        const oppBp4000 = putSpirit(s3NoTarget, "p2", D_ONDESTROY_SP, 1)
        const errNoTarget = handleAction(s3NoTarget, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        if (errNoTarget === null) drainChoices(s3NoTarget, false)
        assert(s3NoTarget.players.p2.field.spirits.some((x) => x.instanceId === oppBp4000.instanceId), "087-e3 地竜0枚でBP4000は上限3000を超え破壊されない")
    }

    console.log("=== 10. BS50-088（e1 陰陽式鬼オープン回収 / e2 ツクヨミ神託回収 / e3 フラッシュ：召喚＆派生後→ツクヨミコア2個で相手コア3個除去） ===")
    {
        // e1: 陰陽式鬼オープン回収＋創界神コア+1
        const s1 = game("bs50-088-e1")
        const gw1 = putGw(s1, "p1", D_TSUKUYOMI, 0)
        s1.players.p1.hand = [D_ONMYO]
        s1.players.p1.deck.unshift(C_088, VANILLA, VANILLA)
        assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "陰陽式鬼召喚")
        assert(s1.players.p1.hand.includes(C_088) && gw1.cores === 1, "088-e1 オープン回収+創界神コア+1")

        // e2: 創界神ツクヨミ《神託》回収＋創界神コア+1
        const s2 = game("bs50-088-e2")
        s2.players.p1.hand = [D_TSUKUYOMI]
        s2.players.p1.deck.unshift(C_088, VANILLA, VANILLA)
        assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "ツクヨミ配置")
        const gw2 = s2.players.p1.field.grandwalkers.find((n) => n.cardId === D_TSUKUYOMI)!
        assert(s2.players.p1.hand.includes(C_088) && gw2.cores === 1, "088-e2 ツクヨミ神託落ち回収+創界神コア+1")

        // e3: トラッシュから妖戒コスト3を無償召喚→ツクヨミのコア2個ボイドで相手スピリットのコア3個リザーブ
        const s3 = game("bs50-088-e3")
        const gw3 = putGw(s3, "p1", D_TSUKUYOMI, 2)
        s3.players.p1.trashCards = [D_YOKAI_C3_SUMMON]
        s3.players.p1.hand = [C_088]
        const opp = putSpirit(s3, "p2", D_HOST_C5, 4)
        const handBefore = s3.players.p1.hand.length
        assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "088-e3 フラッシュ使用")
        assert(s3.players.p1.field.spirits.some((x) => x.cardId === D_YOKAI_C3_SUMMON), "088-e3 妖戒無償召喚")
        assert(s3.players.p1.hand.length === handBefore, "088-e3 召喚時ドローも出る（使用1減+ドロー1増）")
        assert(gw3.cores === 0, `088-e3 ツクヨミコア2個ボイド（実際=${gw3.cores}）`)
        assert(opp.cores === 1, `088-e3 相手スピリットのコア3個リザーブ（実際=${opp.cores}）`)
    }

    console.log("すべてのチェックに合格しました 🎉（part2265）")
} finally {
    unregisterTestCards()
}
