// smoke パート2386（転醒編2段目：場の外では必ず表の番号にする／docs/design/TENSEI.md §2・Q1262・Q1293・Q1300・Q1301・Q1302・Q1305）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    giveBp,
    placeBurst,
    resolveAction,
    runTurnStart,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import type { CardData, CardDataSource, CardInstance, RebirthDef } from "../../server/src/type"
import { zoneCardId } from "../../shared/rules/cardFace"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST3_SPIRIT = "BS01-011" // ドラグサウルス（赤・コスト3・スピリット）
const KOURIN_CARD = "BS40-008" // 煌速龍マッハドラゴン（《煌臨：コスト3以上》）
const BAKUSAI = "BS47-RV006" // 爆砕轟神掌（破壊されたスピリットのコスト合計ぶんデッキ破棄）
const RAMPART = "SD39-013" // ランパートウォール（破壊されたトラッシュのスピリットカード1枚を手札へ）

console.log("=== 前提: 既存カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはロクケラトプス")
    assert(getCard(KOURIN_CARD).name === "煌速龍マッハドラゴン", "KOURIN_CARDは煌速龍マッハドラゴン")
    assert(getCard(BAKUSAI).name === "爆砕轟神掌", "BAKUSAIは爆砕轟神掌")
    assert(getCard(RAMPART).name === "ランパートウォール", "RAMPARTはランパートウォール")
    assert(getCard(COST3_SPIRIT).type === "spirit" && getCard(COST3_SPIRIT).cost >= 3, "COST3_SPIRITはコスト3以上のスピリット")
}

const sampleRebirth: RebirthDef = {
    name: "転醒",
    levels: [1, 2],
    countMax: 3,
    when: [{ on: "selfAttacks", requireOwnBurstSet: false }],
    cores: { type: "none" },
    pay: null,
}

// 1. 表スピリット(コスト3) / 裏スピリット(コスト6)
const SP_F = "TEST-P2386-SP"
const SP_B = "TEST-P2386-SP_B"
// 2. 表ネクサス(コスト3) / 裏スピリット(コスト5)
const NX_F = "TEST-P2386-NX"
const NX_B = "TEST-P2386-NX_B"
// 3. 表ネクサス(コスト3) / 裏ネクサス(コスト5)
const NX2_F = "TEST-P2386-NX2"
const NX2_B = "TEST-P2386-NX2_B"
// 4. 表ブレイヴ(コスト4) / 裏ブレイヴ(コスト6)
const BR_F = "TEST-P2386-BR"
const BR_B = "TEST-P2386-BR_B"

const TEMP_CARDS: CardDataSource[] = [
    {
        cardId: SP_F,
        name: "テスト転醒竜・表",
        type: "spirit",
        face: "front",
        backFace: SP_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["起幻", "古竜"],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 6000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1・Lv2《転醒：自分のカウント3以下》",
        effects: [],
    },
    {
        cardId: SP_B,
        name: "テスト転醒神龍・裏",
        type: "spirit",
        face: "back",
        frontFace: SP_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["起幻", "古竜"],
        levels: [
            { level: 1, cores: 1, bp: 5000 },
            { level: 2, cores: 3, bp: 8000 },
        ],
        symbol: ["red", "red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: NX_F,
        name: "テスト転醒世界・表",
        type: "nexus",
        nexusKind: "normal",
        face: "front",
        backFace: NX_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["起幻"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1・Lv2《転醒：自分のカウント3以下》",
        effects: [],
    },
    {
        cardId: NX_B,
        name: "テスト転醒世界神・裏",
        type: "spirit",
        face: "back",
        frontFace: NX_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [
            { level: 1, cores: 1, bp: 4000 },
            { level: 2, cores: 3, bp: 7000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: NX2_F,
        name: "テスト転醒城・表",
        type: "nexus",
        nexusKind: "normal",
        face: "front",
        backFace: NX2_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 3,
        reduction: ["red"],
        family: ["起幻"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1・Lv2《転醒：自分のカウント3以下》",
        effects: [],
    },
    {
        cardId: NX2_B,
        name: "テスト転醒要塞・裏",
        type: "nexus",
        nexusKind: "normal",
        face: "back",
        frontFace: NX2_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: BR_F,
        name: "テスト転醒剣・表",
        type: "brave",
        braveKind: "normal",
        face: "front",
        backFace: BR_B,
        rebirth: [sampleRebirth],
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["起幻", "剣刃"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        braveCondition: { minCost: 3 },
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv1《転醒：自分のカウント3以下》",
        effects: [],
    },
    {
        cardId: BR_B,
        name: "テスト転醒神剣・裏",
        type: "brave",
        braveKind: "normal",
        face: "back",
        frontFace: BR_F,
        countOnFlip: 1,
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["起幻", "剣刃"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        symbol: ["red"],
        braveCondition: { minCost: 3 },
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
]

const saved = new Map<string, CardData | undefined>()
for (const c of TEMP_CARDS) {
    saved.set(c.cardId, CARD_DB.get(c.cardId))
    CARD_DB.set(c.cardId, c as CardData)
}

function makeGame(id: string): GameState {
    const s = createGame(`p2386-${id}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function answerBurst(s: GameState, activate: boolean, declineFlash = true): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        const opts = pc.options ?? []
        if (opts.includes("発動する") && opts.includes("発動しない")) {
            act(s, pc.pid, { type: "resolveChoice", option: activate ? "発動する" : "発動しない" })
            continue
        }
        if (declineFlash && opts.includes("発揮しない")) {
            act(s, pc.pid, { type: "resolveChoice", option: "発揮しない" })
            continue
        }
        if (opts.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", option: opts[0]! })
            continue
        }
        if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            continue
        }
        break
    }
}

try {
    console.log("=== 0. zoneCardId 単体確認 ===")
    {
        assert(zoneCardId({ cardId: SP_B }) === SP_F, "裏の面は表の番号を返す")
        assert(zoneCardId({ cardId: SP_F }) === SP_F, "表の面はそのまま返す")
        assert(zoneCardId({ cardId: VANILLA }) === VANILLA, "通常カードはそのまま返す")
    }

    console.log("=== 1. スピリット（裏面）：破壊・バトル破壊・消滅・バウンス・手元・除外 ===")
    // 1-1. 効果で破壊
    {
        const s = makeGame("sp-destroy")
        putSpirit(s, "p1", SP_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        assert(s.players.p1.trashCards.includes(SP_F), "効果破壊：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(SP_B), "効果破壊：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "効果破壊：場の外に裏面なし")
    }
    // 1-2. バトルで破壊
    {
        const s = makeGame("sp-battle")
        const atk = putSpirit(s, "p1", SP_B, 1)
        const blk = putSpirit(s, "p2", VANILLA, 1)
        giveBp(s, blk, 10000)
        s.phase = "attack"
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "裏面スピリットでアタック")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(act(s, "p2", { type: "block", instanceId: blk.instanceId }) === null, "相手がブロック")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(s.players.p1.trashCards.includes(SP_F), "バトル破壊：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(SP_B), "バトル破壊：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "バトル破壊：場の外に裏面なし")
    }
    // 1-3. コア除去で消滅
    {
        const s = makeGame("sp-core-vanish")
        putSpirit(s, "p1", SP_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "removeCores", from: ["spirit"], to: "trash", count: 1 })
        assert(s.players.p1.trashCards.includes(SP_F), "コア除去消滅：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(SP_B), "コア除去消滅：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "コア除去消滅：場の外に裏面なし")
    }
    // 1-4. 維持コア不足で消滅
    {
        const s = makeGame("sp-deplete")
        const sp = putSpirit(s, "p1", SP_B, 1)
        assert(
            act(s, "p1", {
                type: "moveCore",
                instanceId: sp.instanceId,
                direction: "remove",
                confirmDeplete: true,
            }) === null,
            "維持コアを外して消滅",
        )
        assert(s.players.p1.trashCards.includes(SP_F), "維持コア不足消滅：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(SP_B), "維持コア不足消滅：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "維持コア不足消滅：場の外に裏面なし")
    }
    // 1-5. 手札に戻る
    {
        const s = makeGame("sp-hand")
        putSpirit(s, "p1", SP_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.hand.includes(SP_F), "手札バウンス：手札に表の番号が入る")
        assert(!s.players.p1.hand.includes(SP_B), "手札バウンス：手札に裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "手札バウンス：場の外に裏面なし")
    }
    // 1-6. デッキの上に戻る
    {
        const s = makeGame("sp-deck-top")
        putSpirit(s, "p1", SP_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "deckTop", count: 1 })
        assert(s.players.p1.deck[0] === SP_F, "デッキ上バウンス：デッキ先頭が表の番号")
        assert(!s.players.p1.deck.includes(SP_B), "デッキ上バウンス：デッキに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "デッキ上バウンス：場の外に裏面なし")
    }
    // 1-7. デッキの下に戻る
    {
        const s = makeGame("sp-deck-bottom")
        putSpirit(s, "p1", SP_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "deckBottom", count: 1 })
        assert(s.players.p1.deck.at(-1) === SP_F, "デッキ下バウンス：デッキ末尾が表の番号")
        assert(!s.players.p1.deck.includes(SP_B), "デッキ下バウンス：デッキに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "デッキ下バウンス：場の外に裏面なし")
    }
    // 1-8. 手元に置く
    {
        const s = makeGame("sp-tegamoto")
        putSpirit(s, "p1", SP_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "tegamoto", count: 1 })
        assert(s.players.p1.tegamoto.includes(SP_F), "手元送り：手元に表の番号が入る")
        assert(!s.players.p1.tegamoto.includes(SP_B), "手元送り：手元に裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "手元送り：場の外に裏面なし")
    }
    // 1-9. 除外（破壊待機から自身を除外）
    {
        const s = makeGame("sp-exclude")
        const sp = putSpirit(s, "p1", SP_B, 1)
        sp.waiting = { kind: "destroy", event: "test-exclude" }
        resolveAction(s, "p1", sp, { type: "excludeFromGame", target: "self" })
        assert(s.players.p1.excludedCards.includes(SP_F), "除外：除外ゾーンに表の番号が入る")
        assert(!s.players.p1.excludedCards.includes(SP_B), "除外：除外ゾーンに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "除外：場の外に裏面なし")
    }

    console.log("=== 2. ネクサス（裏面）：破壊・手札に戻る・デッキに戻る ===")
    // 2-1. ネクサス破壊
    {
        const s = makeGame("nx-destroy")
        putNexus(s, "p1", NX2_B, 0)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", nexus: "only", count: 1 })
        assert(s.players.p1.trashCards.includes(NX2_F), "ネクサス破壊：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(NX2_B), "ネクサス破壊：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "ネクサス破壊：場の外に裏面なし")
    }
    // 2-2. ネクサス手札に戻る
    {
        const s = makeGame("nx-hand")
        putNexus(s, "p1", NX2_B, 0)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", nexus: "only", count: 1 })
        assert(s.players.p1.hand.includes(NX2_F), "ネクサス手札バウンス：手札に表の番号が入る")
        assert(!s.players.p1.hand.includes(NX2_B), "ネクサス手札バウンス：手札に裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "ネクサス手札バウンス：場の外に裏面なし")
    }
    // 2-3. ネクサスデッキに戻る（上・下）
    {
        const s1 = makeGame("nx-deck-top")
        putNexus(s1, "p1", NX2_B, 0)
        const opp1 = putSpirit(s1, "p2", VANILLA, 1)
        resolveAction(s1, "p2", opp1, { type: "return", to: "deckTop", nexus: "only", count: 1 })
        assert(s1.players.p1.deck[0] === NX2_F, "ネクサスデッキ上バウンス：デッキ先頭が表の番号")
        assert(!s1.players.p1.deck.includes(NX2_B), "ネクサスデッキ上バウンス：デッキに裏の番号が無い")

        const s2 = makeGame("nx-deck-bottom")
        putNexus(s2, "p1", NX2_B, 0)
        const opp2 = putSpirit(s2, "p2", VANILLA, 1)
        resolveAction(s2, "p2", opp2, { type: "return", to: "deckBottom", nexus: "only", count: 1 })
        assert(s2.players.p1.deck.at(-1) === NX2_F, "ネクサスデッキ下バウンス：デッキ末尾が表の番号")
        assert(!s2.players.p1.deck.includes(NX2_B), "ネクサスデッキ下バウンス：デッキに裏の番号が無い")
    }

    console.log("=== 3. ブレイヴ（裏面）：スピリット状態・合体中の破壊と手札戻り ===")
    // 3-1. スピリット状態で破壊
    {
        const s = makeGame("br-sp-destroy")
        putSpirit(s, "p1", BR_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        assert(s.players.p1.trashCards.includes(BR_F), "ブレイヴ(スピリット状態)破壊：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(BR_B), "ブレイヴ(スピリット状態)破壊：トラッシュに裏の番号が無い")
    }
    // 3-2. スピリット状態で手札に戻る
    {
        const s = makeGame("br-sp-hand")
        putSpirit(s, "p1", BR_B, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.hand.includes(BR_F), "ブレイヴ(スピリット状態)手札戻り：手札に表の番号が入る")
        assert(!s.players.p1.hand.includes(BR_B), "ブレイヴ(スピリット状態)手札戻り：手札に裏の番号が無い")
    }
    // 3-3. 合体中で破壊
    {
        const s = makeGame("br-comb-destroy")
        const host = putSpirit(s, "p1", COST3_SPIRIT, 1)
        const br = createInstance(BR_B, s.turn, 0)
        attachBrave(s, "p1", host, br)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroyBrave" })
        assert(s.players.p1.trashCards.includes(BR_F), "ブレイヴ(合体中)破壊：トラッシュに表の番号が入る")
        assert(!s.players.p1.trashCards.includes(BR_B), "ブレイヴ(合体中)破壊：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "ブレイヴ(合体中)破壊：場の外に裏面なし")
    }
    // 3-4. 合体中で手札に戻る
    {
        const s = makeGame("br-comb-hand")
        const host = putSpirit(s, "p1", COST3_SPIRIT, 1)
        const br = createInstance(BR_B, s.turn, 0)
        attachBrave(s, "p1", host, br)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", target: "opponentBrave", count: 1 })
        assert(s.players.p1.hand.includes(BR_F), "ブレイヴ(合体中)手札戻り：手札に表の番号が入る")
        assert(!s.players.p1.hand.includes(BR_B), "ブレイヴ(合体中)手札戻り：手札に裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "ブレイヴ(合体中)手札戻り：場の外に裏面なし")
    }

    console.log("=== 4. 《煌臨》で裏の面の上に重ねる（Q1293） ===")
    {
        const s = makeGame("kourin-back")
        const sp = putSpirit(s, "p1", SP_B, 2)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.hand = [KOURIN_CARD]
        s.phase = "attack"
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
        act(s, "p2", { type: "pass" })
        const err = act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sp.instanceId })
        assert(err === null, `裏の面への《煌臨》が通る（${err ?? "OK"}）`)
        assert(sp.cardId === KOURIN_CARD, "重なったカードが煌臨スピリットになる")
        assert(
            (sp.kourinOrigins ?? []).length === 1 && sp.kourinOrigins![0] === SP_F,
            `Q1293：煌臨元が表の番号になる（${JSON.stringify(sp.kourinOrigins)}）`,
        )
        assert(checkNoBackFaceOffField(s) === null, "《煌臨》直後：場の外（煌臨元）に裏面なし")

        // その《煌臨》スピリットが破壊されたとき、煌臨元も表の番号でトラッシュへ
        const opp = putSpirit(s, "p2", VANILLA, 1)
        destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: sp.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
        assert(s.players.p1.trashCards.includes(KOURIN_CARD), "煌臨スピリット本体がトラッシュへ")
        assert(s.players.p1.trashCards.includes(SP_F), "煌臨元も表の番号でトラッシュへ")
        assert(!s.players.p1.trashCards.includes(SP_B), "トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "煌臨スピリット破壊後：場の外に裏面なし")
    }

    console.log("=== 5. 破壊されたスピリットのコストは裏のコストで見る（Q1301・BS47-RV006 爆砕轟神掌） ===")
    {
        const s = makeGame("q1301-bakusai")
        putSpirit(s, "p1", SP_B, 1) // 表コスト3 / 裏コスト6
        placeBurst(s, "p1", BAKUSAI)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        const deckBefore = s.players.p2.deck.length
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        answerBurst(s, true, true)
        const milled = deckBefore - s.players.p2.deck.length
        assert(milled === 6, `Q1301：裏のコスト6枚ぶん破棄される（実際: ${milled}枚、表コストは3）`)
        assert(s.players.p1.trashCards.includes(SP_F), "Q1301：トラッシュには表の番号が入る")
        assert(!s.players.p1.trashCards.includes(SP_B), "Q1301：トラッシュに裏の番号が無い")
        assert(checkNoBackFaceOffField(s) === null, "Q1301：場の外に裏面なし")
    }

    console.log("=== 6. 「トラッシュにあるスピリットカード」は表で見る（Q1302・SD39-013 ランパートウォール） ===")
    // 6-1. 表がネクサス・裏がスピリット → トラッシュではネクサスカードなので戻せない
    {
        const s = makeGame("q1302-front-nexus")
        const sp = putSpirit(s, "p1", NX_B, 1)
        placeBurst(s, "p1", RAMPART)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        answerBurst(s, true, true)
        assert(s.players.p1.trashCards.includes(NX_F), "Q1302(表ネクサス)：表のネクサス番号がトラッシュに残る")
        assert(!s.players.p1.hand.includes(NX_F) && !s.players.p1.hand.includes(NX_B), "Q1302(表ネクサス)：「トラッシュにあるスピリットカード」では手札に戻せない")
        assert(checkNoBackFaceOffField(s) === null, "Q1302(表ネクサス)：場の外に裏面なし")
    }
    // 6-2. 表がスピリット・裏がスピリット → トラッシュでもスピリットカードなので表の番号で手札に戻せる
    {
        const s = makeGame("q1302-front-spirit")
        const sp = putSpirit(s, "p1", SP_B, 1)
        placeBurst(s, "p1", RAMPART)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        answerBurst(s, true, true)
        assert(s.players.p1.hand.includes(SP_F), "Q1302(表スピリット)：表の番号で手札に戻せる")
        assert(!s.players.p1.hand.includes(SP_B), "Q1302(表スピリット)：手札に裏の番号が無い")
        assert(!s.players.p1.trashCards.includes(SP_F) && !s.players.p1.trashCards.includes(SP_B), "Q1302(表スピリット)：トラッシュから回収済み")
        assert(checkNoBackFaceOffField(s) === null, "Q1302(表スピリット)：場の外に裏面なし")
    }
} finally {
    for (const [id, prev] of saved) {
        if (prev === undefined) CARD_DB.delete(id)
        else CARD_DB.set(id, prev)
    }
}
