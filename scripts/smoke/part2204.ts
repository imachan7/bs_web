// smoke パート2204（BS48-gw14：BS48-001 アバタードラゴン・レッド / BS48-004 アバタードラゴン・ブルー / BS48-005 宮殿龍タージドラゴン / BS48-065 天空勇士ハルシエシス。FW1-1・FW1-2・FW1-3・FW1-6・BS48_QA Q7683〜Q7686・Q19555・Q19556）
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
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveCardCandidates } from "../../server/src/logic/actions/moveCardsCandidates"
import { moveCardsHandGainBlocked } from "../../server/src/logic/handGate"
import { moveCardCandidatesShared, moveCardsPayableShared } from "../../shared/rules/payMoveCards"
import type { CardData, MoveCardsAction } from "../../server/src/type"

const C_001 = "BS48-001" // アバタードラゴン・レッド（赤・コスト3・Lv1(1):4000・古竜/創造）
const C_004 = "BS48-004" // アバタードラゴン・ブルー（赤・コスト4・Lv1(1):7000・古竜/創造）
const C_005 = "BS48-005" // 宮殿龍タージドラゴン（赤・コスト4・Lv1(1):4000/Lv2(2):5000/Lv3(5):8000・天渡/古竜）
const C_065 = "BS48-065" // 天空勇士ハルシエシス（緑・アルティメット・コスト6・Lv3(1):9000/Lv4(3):13000・界渡/爪鳥）

const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_DAN = "BS47-CP07" // 激突王ダン（赤・創界神ネクサス・《神託》に古竜あり）
const GW_BRAHMA = "SD48-X03" // 創界神ブラフマー（6色・創界神ネクサス）
const GW_HORUS = "BS47-X07" // 創界神ホルス（緑・創界神ネクサス・【神技】4枚オープン召喚）
const C_SOUCHO_SP = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ（緑・爪鳥スピリット）
const C_SOUCHO_ULT4 = "BS47-077" // 天空勇士ジェト・イーグル（緑・コスト4・爪鳥アルティメット）
const C_SOUCHO_ULT8 = "BS47-078" // 天空の双璧イネブ・ヴァルチャー（緑・コスト8・爪鳥アルティメット）
const C_OTHER_ULT5 = "BS47-080" // 聖刻騎兵キャバルリー・アーネジェウ（白・コスト5・爪鳥なしアルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

// テスト補助用ダミーカード
const D_BLUE_SRC = "ZTEST2204-BLUE-SRC" // 青1色スピリット
const D_GW_BLUE = "ZTEST2204-GW-BLUE" // 青1色創界神ネクサス
const D_DESTROY_BURST = "ZTEST2204-BURST-DEST" // 相手による自分のスピリットの消滅/破壊後バースト
const D_GREEN_ULT = "ZTEST2204-GREEN-ULT" // 緑1色アルティメット
const D_DUAL_ULT = "ZTEST2204-DUAL-ULT" // 緑/白2色アルティメット
const D_SOUCHO_SP5 = "ZTEST2204-SOUCHO-SP5" // コスト5・爪鳥スピリット

const dummyOracle = getCard(GW_APOLLO).oracle!
const dummyCards: CardData[] = [
    {
        cardId: D_BLUE_SRC,
        name: "テスト青スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["闘神"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_GW_BLUE,
        name: "テスト青創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: dummyOracle,
        coreLimit: null,
        colors: ["blue"],
        cost: 2,
        reduction: ["blue"],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_DESTROY_BURST,
        name: "テスト破壊後バースト",
        type: "magic",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "【バースト：相手による自分のスピリットの消滅/破壊後】1枚ドローする。",
        effects: [
            {
                id: "ZTEST2204-BURST-DEST-e1",
                kind: "burst",
                event: "ownSpiritDestroyed",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_GREEN_ULT,
        name: "テスト緑1色アルティメット",
        type: "ultimate",
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["爪鳥"],
        levels: [{ level: 3, cores: 1, bp: 8000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_DUAL_ULT,
        name: "テスト2色アルティメット",
        type: "ultimate",
        colors: ["green", "white"],
        cost: 5,
        reduction: [],
        family: ["爪鳥"],
        levels: [{ level: 3, cores: 1, bp: 8000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_SOUCHO_SP5,
        name: "テスト爪鳥コスト5スピリット",
        type: "spirit",
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["爪鳥"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]
for (const c of dummyCards) CARD_DB.set(c.cardId, c)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C_001).name === "アバタードラゴン・レッド" && getCard(C_001).type === "spirit" && getCard(C_001).cost === 3, "BS48-001")
    assert(getCard(C_004).name === "アバタードラゴン・ブルー" && getCard(C_004).type === "spirit" && getCard(C_004).cost === 4, "BS48-004")
    assert(getCard(C_005).name === "宮殿龍タージドラゴン" && getCard(C_005).type === "spirit" && getCard(C_005).cost === 4, "BS48-005")
    assert(getCard(C_065).name === "天空勇士ハルシエシス" && getCard(C_065).type === "ultimate" && getCard(C_065).cost === 6, "BS48-065")
    assert(getCard(GW_APOLLO).name === "創界神アポローン" && getCard(GW_APOLLO).nexusKind === "grandwalker", "GW_APOLLO")
    assert(getCard(GW_BRAHMA).name === "創界神ブラフマー" && getCard(GW_BRAHMA).nexusKind === "grandwalker", "GW_BRAHMA")
    assert(getCard(GW_HORUS).name === "創界神ホルス" && getCard(GW_HORUS).nexusKind === "grandwalker", "GW_HORUS")
    assert(getCard(C_SOUCHO_SP).family.includes("爪鳥") && getCard(C_SOUCHO_SP).type === "spirit", "C_SOUCHO_SP")
    assert(getCard(C_SOUCHO_ULT4).family.includes("爪鳥") && getCard(C_SOUCHO_ULT4).cost === 4, "C_SOUCHO_ULT4")
    assert(getCard(C_SOUCHO_ULT8).family.includes("爪鳥") && getCard(C_SOUCHO_ULT8).cost === 8, "C_SOUCHO_ULT8")
    assert(!getCard(C_OTHER_ULT5).family.includes("爪鳥") && getCard(C_OTHER_ULT5).cost === 5, "C_OTHER_ULT5")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS48-001 / BS48-004 (e1a/e1b FW1-1): オープン & 赤創界神トラッシュ送り→手元に置ける ===")
for (const cid of [C_001, C_004] as const) {
    // 1a: 自分の赤の効果でデッキからオープン → 手元に置ける（対話で承諾・拒否）
    {
        const s = game(`1a-accept-${cid}`, true)
        const redSrc = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.deck.unshift(cid)
        resolveAction(s, "p1", redSrc, { type: "revealOpen", count: 1 })
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("手元に置く") === true, `${cid} 1a: オープン手元置き確認が出る`)
        const err = handleAction(s, "p1", { type: "resolveChoice", option: "手元に置く" })
        assert(err === null, `${cid} 1a: 手元に置く応答 (${err})`)
        assert(s.players.p1.tegamoto.includes(cid), `${cid} 1a: 承諾で手元に置かれた`)
    }
    {
        const s = game(`1a-decline-${cid}`, true)
        const redSrc = putSpirit(s, "p1", VANILLA, 1)
        s.players.p1.deck.unshift(cid)
        resolveAction(s, "p1", redSrc, { type: "revealOpen", count: 1 })
        const err = handleAction(s, "p1", { type: "resolveChoice", option: "置かない" })
        assert(err === null, `${cid} 1a: 置かない応答 (${err})`)
        assert(!s.players.p1.tegamoto.includes(cid), `${cid} 1a: 断れば手元に置かれない`)
    }
    // 1a陰性: 自分の青の効果 / 相手の赤の効果でオープン → 手元に置けない
    {
        const sBlue = game(`1a-blue-${cid}`, true)
        const blueSrc = putSpirit(sBlue, "p1", D_BLUE_SRC, 1)
        sBlue.players.p1.deck.unshift(cid)
        resolveAction(sBlue, "p1", blueSrc, { type: "revealOpen", count: 1 })
        assert(sBlue.pendingChoice === null && !sBlue.players.p1.tegamoto.includes(cid), `${cid} 1a: 自分の青の効果オープンでは置けない`)

        const sOpp = game(`1a-opp-${cid}`, true)
        const oppRed = putSpirit(sOpp, "p2", VANILLA, 1)
        sOpp.players.p1.deck.unshift(cid)
        resolveAction(sOpp, "p2", oppRed, { type: "revealOpen", from: "opponentDeck", count: 1 })
        assert(sOpp.pendingChoice === null && !sOpp.players.p1.tegamoto.includes(cid), `${cid} 1a: 相手の赤の効果オープンでは置けない`)
    }

    // 1b (FW1-1 残り): 自分の赤の創界神ネクサスの《神託》（配置時）でトラッシュに置かれた → 対話で手元に置ける / 断れる
    {
        const s = game(`1b-oracle-accept-${cid}`, true)
        s.players.p1.hand.push(GW_APOLLO)
        s.players.p1.deck.unshift(cid, VANILLA, VANILLA)
        let err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(err === null, `${cid} 1b: 創界神アポローン配置 (${err})`)
        while (s.pendingChoice?.kind === "option" && !s.pendingChoice.options?.includes("手元に置く")) {
            err = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
            assert(err === null, `${cid} 1b: 配置/神託の途中選択 (${err})`)
        }
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("手元に置く") === true, `${cid} 1b: 《神託》トラッシュ送り後に手元置き確認が出る`)
        err = handleAction(s, "p1", { type: "resolveChoice", option: "手元に置く" })
        assert(err === null, `${cid} 1b: 手元に置く応答 (${err})`)
        assert(s.players.p1.tegamoto.includes(cid), `${cid} 1b: 《神託》でトラッシュに置かれたカードを手元に置いた`)
        assert(!s.players.p1.trashCards.includes(cid), `${cid} 1b: トラッシュから取り除かれた`)
    }
    {
        const s = game(`1b-oracle-decline-${cid}`, true)
        s.players.p1.hand.push(GW_APOLLO)
        s.players.p1.deck.unshift(cid, VANILLA, VANILLA)
        let err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(err === null, `${cid} 1b-dec: 配置 (${err})`)
        while (s.pendingChoice?.kind === "option" && !s.pendingChoice.options?.includes("手元に置かない")) {
            err = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
            assert(err === null, `${cid} 1b-dec: 配置/神託の途中選択 (${err})`)
        }
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("手元に置かない") === true, `${cid} 1b-dec: 断る選択肢がある`)
        err = handleAction(s, "p1", { type: "resolveChoice", option: "手元に置かない" })
        assert(err === null, `${cid} 1b-dec: 断る応答 (${err})`)
        assert(!s.players.p1.tegamoto.includes(cid) && s.players.p1.trashCards.includes(cid), `${cid} 1b-dec: 断ればトラッシュに残る`)
    }
    // 1b: 非《神託》の赤創界神効果でデッキ破棄 → 手元に置ける
    {
        const s = game(`1b-gw-mill-${cid}`)
        const gw = putGw(s, "p1", GW_APOLLO, 3)
        s.players.p1.deck.unshift(cid)
        resolveAction(s, "p1", gw, { type: "discard", from: "deck", side: "own", count: 1 })
        assert(s.players.p1.tegamoto.includes(cid) && !s.players.p1.trashCards.includes(cid), `${cid} 1b: 赤創界神の通常デッキ破棄でも手元に置ける`)
    }
    // 1b陰性: 自分の赤スピリット / 自分の青創界神 / 相手の赤創界神の効果でトラッシュ → 置けない
    {
        const sRedSp = game(`1b-red-sp-${cid}`, true)
        const redSp = putSpirit(sRedSp, "p1", VANILLA, 1)
        sRedSp.players.p1.deck.unshift(cid)
        resolveAction(sRedSp, "p1", redSp, { type: "discard", from: "deck", side: "own", count: 1 })
        assert(sRedSp.pendingChoice === null && !sRedSp.players.p1.tegamoto.includes(cid) && sRedSp.players.p1.trashCards.includes(cid), `${cid} 1b: 自分の赤スピリットの効果では置けない`)

        const sBlueGw = game(`1b-blue-gw-${cid}`, true)
        const blueGw = putGw(sBlueGw, "p1", D_GW_BLUE, 3)
        sBlueGw.players.p1.deck.unshift(cid)
        resolveAction(sBlueGw, "p1", blueGw, { type: "discard", from: "deck", side: "own", count: 1 })
        assert(sBlueGw.pendingChoice === null && !sBlueGw.players.p1.tegamoto.includes(cid) && sBlueGw.players.p1.trashCards.includes(cid), `${cid} 1b: 自分の青創界神の効果では置けない`)

        const sOppGw = game(`1b-opp-gw-${cid}`, true)
        const oppGw = putGw(sOppGw, "p2", GW_APOLLO, 3)
        sOppGw.players.p1.deck.unshift(cid)
        resolveAction(sOppGw, "p2", oppGw, { type: "discard", from: "deck", side: "opponent", count: 1 })
        assert(sOppGw.pendingChoice === null && !sOppGw.players.p1.tegamoto.includes(cid) && sOppGw.players.p1.trashCards.includes(cid), `${cid} 1b: 相手の赤創界神の効果では置けない`)
    }
}

console.log("=== 2. BS48-001 / BS48-004 (e2/e3 FW1-2): 効果召喚コスト0・《神託》なし／通常召喚は元コスト・《神託》あり ===")
for (const cid of [C_001, C_004] as const) {
    // 2a: 効果で召喚（pay:"cost"）→ コスト0（支払い0）かつ《神託》なし
    {
        const s = game(`2a-eff-${cid}`)
        const gw = putGw(s, "p1", GW_DAN, 0)
        const src = putSpirit(s, "p1", D_BLUE_SRC, 1)
        s.players.p1.tegamoto.push(cid)
        s.players.p1.reserve = 2
        resolveAction(s, "p1", src, { type: "moveCards", from: "tegamoto", dest: "summon", count: 1, pay: "cost" })
        const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === cid)
        assert(summoned !== undefined, `${cid} 2a: 手元から効果で召喚された`)
        assert(s.players.p1.trashCores === 0, `${cid} 2a: 効果召喚コスト0で支払い0 (trashCores=${s.players.p1.trashCores})`)
        assert(gw.cores === 0, `${cid} 2a: 効果召喚では《神託》が発揮されない (gw.cores=${gw.cores})`)
    }
    // 2b: 通常召喚（手札から）→ 元のコスト（001=3, 004=4）かつ《神託》発揮
    {
        const s = game(`2b-normal-${cid}`)
        const gw = putGw(s, "p1", GW_DAN, 0)
        s.players.p1.hand.push(cid)
        s.players.p1.reserve = 6
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(err === null, `${cid} 2b: 通常召喚 (${err})`)
        const expectedPaid = cid === C_001 ? 3 : 3 // 001: コスト3軽減0→3 / 004: コスト4神軽減1→3
        assert(s.players.p1.trashCores === expectedPaid, `${cid} 2b: 通常召喚は軽減後コスト${expectedPaid}を払う (trashCores=${s.players.p1.trashCores})`)
        assert(gw.cores === 1, `${cid} 2b: 通常召喚では《神託》が発揮される (gw.cores=${gw.cores})`)
    }
}

console.log("=== 3. BS48-001 / BS48-004 (e4): 相手によって離れるとき手元に置く（Q7683〜Q7686） ===")
for (const cid of [C_001, C_004] as const) {
    // 3a: Q7683/Q7685「この効果で破壊したスピリットの効果は発揮されない」(suppressOwnEffects)＋効果無効でも手元に置く
    {
        const s = game(`3a-suppress-${cid}`)
        const sp = putSpirit(s, "p1", cid, 1)
        sp.timedEffectsDisabled = true
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1, suppressOwnEffects: true })
        assert(s.players.p1.tegamoto.includes(cid) && !s.players.p1.trashCards.includes(cid), `${cid} 3a: Q7683/Q7685 効果無効破壊でも手元に置く`)
    }
    // 3b: Q7684/Q7686 破壊後バーストは発動できない
    {
        const s = game(`3b-burst-${cid}`, true)
        putSpirit(s, "p1", cid, 1)
        placeBurst(s, "p1", D_DESTROY_BURST)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        assert(s.players.p1.tegamoto.includes(cid), `${cid} 3b: 手元に置かれた`)
        assert(s.players.p1.burst === D_DESTROY_BURST && s.pendingChoice === null, `${cid} 3b: Q7684/Q7686 破壊後バーストは発動できない`)
    }
    // 3c: 相手の消滅・バウンスでも手元に置く
    {
        const sVan = game(`3c-van-${cid}`)
        putSpirit(sVan, "p1", cid, 1)
        const opp1 = putSpirit(sVan, "p2", VANILLA, 1)
        resolveAction(sVan, "p2", opp1, { type: "removeCores", from: ["spirit"], count: 1, to: "reserve" })
        assert(sVan.players.p1.tegamoto.includes(cid) && !sVan.players.p1.trashCards.includes(cid), `${cid} 3c: 相手の効果消滅でも手元に置く`)

        const sRet = game(`3c-ret-${cid}`)
        putSpirit(sRet, "p1", cid, 1)
        const opp2 = putSpirit(sRet, "p2", VANILLA, 1)
        resolveAction(sRet, "p2", opp2, { type: "return", to: "hand", count: 1 })
        assert(sRet.players.p1.tegamoto.includes(cid) && !sRet.players.p1.hand.includes(cid), `${cid} 3c: 相手の効果バウンスでも手元に置く`)
    }
    // 3d: 自分の効果で離れるときは働かない
    {
        const sOwn = game(`3d-own-${cid}`)
        const sp = putSpirit(sOwn, "p1", cid, 1)
        resolveAction(sOwn, "p1", sp, { type: "destroy", side: "own", count: 1 })
        assert(!sOwn.players.p1.tegamoto.includes(cid) && sOwn.players.p1.trashCards.includes(cid), `${cid} 3d: 自分の効果破壊では手元に置かない`)
    }
}

console.log("=== 4. BS48-005 宮殿龍タージドラゴン (e1 FW1-3 / e2 / e3) ===")
{
    // 4a (FW1-3): 相手の効果で相手自身の手元（表向き・裏向き）を手札に戻せない（サーバーと shared で同じ判定）
    const s = game("4a-fw13-block")
    putSpirit(s, "p1", C_005, 1)
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    s.players.p2.tegamoto.push(VANILLA)
    s.players.p2.tegamotoFaceDown.push(D_BLUE_SRC)
    const returnFaceUp: MoveCardsAction = { type: "moveCards", from: "tegamoto", dest: "hand", count: 1 }
    assert(moveCardCandidates(s, "p2", "p1", returnFaceUp).length === 0, "4a: server候補は0件")
    assert(moveCardCandidatesShared(s, "p2", returnFaceUp).length === 0, "4a: shared候補も0件")
    assert(!moveCardsPayableShared(s, "p2", oppSrc, returnFaceUp, "spirit"), "4a: shared payable=false")
    assert(moveCardsHandGainBlocked(s, "p2", returnFaceUp), "4a: server moveCardsHandGainBlocked=true")
    resolveAction(s, "p2", oppSrc, returnFaceUp)
    assert(s.players.p2.tegamoto.includes(VANILLA) && s.players.p2.hand.length === 0, "4a: 表向き手元は戻せない")

    // 裏向き手元も同様に止められる（alsoFrom:"tegamotoFaceDown" 経由での候補・実行の両面）
    const returnFaceDown: MoveCardsAction = { type: "moveCards", from: "tegamoto", alsoFrom: "tegamotoFaceDown", dest: "hand", count: 1 }
    assert(moveCardCandidates(s, "p2", "p1", returnFaceDown).length === 0, "4a-fd: 裏向き手元のserver候補は0件")
    assert(moveCardCandidatesShared(s, "p2", returnFaceDown).length === 0, "4a-fd: 裏向き手元のshared候補も0件")
    resolveAction(s, "p2", oppSrc, returnFaceDown)
    assert(s.players.p2.tegamotoFaceDown.includes(D_BLUE_SRC) && s.players.p2.hand.length === 0, "4a-fd: 裏向き手元も戻せない")

    // 4b: 自分（005持ち主）の効果で相手の手元を手札に戻すことは止めない
    const ownReturnOpp: MoveCardsAction = { type: "moveCards", from: "tegamoto", side: "opponent", dest: "hand", count: 1 }
    const mySrc = putSpirit(s, "p1", VANILLA, 1)
    assert(moveCardCandidates(s, "p1", "p2", ownReturnOpp).length === 1, "4b: 005持ち主の効果なら相手手元の候補が出る")
    assert(moveCardCandidatesShared(s, "p1", ownReturnOpp).length === 1, "4b: sharedも一致")
    resolveAction(s, "p1", mySrc, ownReturnOpp)
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.hand.includes(VANILLA), "4b: 005持ち主の効果で相手手元を手札に戻せた")

    // 4c: 005持ち主自身の効果で自分の手元を手札に戻すことは止めない
    s.players.p1.tegamoto.push(VANILLA)
    resolveAction(s, "p1", mySrc, { type: "moveCards", from: "tegamoto", dest: "hand", count: 1 })
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.hand.includes(VANILLA), "4c: 自分の手元は戻せる")

    // 4d: 相手が手元から召喚することは止めない
    const sSum = game("4d-tegamoto-summon")
    putSpirit(sSum, "p2", C_005, 1) // p2 に 005、p1 が手元から召喚する側（p1 ターン）
    sSum.players.p1.tegamoto.push(VANILLA)
    const err = handleAction(sSum, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `4d: 相手の手元からの通常召喚は止めない (${err})`)
    assert(sSum.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "4d: 手元から召喚成功")

    // 4e: 005 が場にいないときは、相手自身の効果で手元を手札に戻せる
    const sNo = game("4e-no-005")
    const oppSrc2 = putSpirit(sNo, "p2", VANILLA, 1)
    sNo.players.p2.tegamoto.push(VANILLA)
    resolveAction(sNo, "p2", oppSrc2, returnFaceUp)
    assert(sNo.players.p2.tegamoto.length === 0 && sNo.players.p2.hand.includes(VANILLA), "4e: 005不在なら戻せる")
}
{
    // 4f (e2): アタック時 1ドロー＋ブラフマー創界神コア1個ボイドで追加1ドロー（払う／断る／ブラフマーなし）
    const sPay = game("4f-pay", true)
    const sp = putSpirit(sPay, "p1", C_005, 1)
    let err = handleAction(sPay, "p1", { type: "nextPhase" })
    assert(err === null, `4f-pay: アタックステップ (${err})`)
    const brahma = putGw(sPay, "p1", GW_BRAHMA, 2)
    err = handleAction(sPay, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(err === null, `4f-pay: アタック宣言 (${err})`)
    assert(sPay.players.p1.hand.length === 1, `4f-pay: まず1枚ドロー (got ${sPay.players.p1.hand.length})`)
    assert(sPay.pendingChoice?.kind === "option", "4f-pay: ブラフマーコア支払いの確認が出る")
    const yesOpt = sPay.pendingChoice!.options![0]!
    err = handleAction(sPay, "p1", { type: "resolveChoice", option: yesOpt })
    assert(err === null, `4f-pay: 支払い承諾 (${err})`)
    assert(sPay.players.p1.hand.length === 2 && brahma.cores === 1, `4f-pay: 計2枚ドロー・ブラフマーコア2→1 (hand=${sPay.players.p1.hand.length}, cores=${brahma.cores})`)

    const sDec = game("4f-dec", true)
    const sp2 = putSpirit(sDec, "p1", C_005, 1)
    assert(handleAction(sDec, "p1", { type: "nextPhase" }) === null, "4f-dec: attack")
    const brahma2 = putGw(sDec, "p1", GW_BRAHMA, 2)
    assert(handleAction(sDec, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "4f-dec: attack decl")
    const noOpt = sDec.pendingChoice!.options![1]!
    assert(handleAction(sDec, "p1", { type: "resolveChoice", option: noOpt }) === null, "4f-dec: 支払い拒否")
    assert(sDec.players.p1.hand.length === 1 && brahma2.cores === 2, "4f-dec: 断れば1枚だけドロー・コア不変")

    const sNone = game("4f-none", true)
    const sp3 = putSpirit(sNone, "p1", C_005, 1)
    putGw(sNone, "p1", GW_APOLLO, 2) // ブラフマーではない創界神
    assert(handleAction(sNone, "p1", { type: "nextPhase" }) === null, "4f-none: attack")
    assert(handleAction(sNone, "p1", { type: "attack", instanceId: sp3.instanceId }) === null, "4f-none: attack decl")
    assert(sNone.pendingChoice === null && sNone.players.p1.hand.length === 1, "4f-none: ブラフマーなしでも1枚ドローし確認は出ない")
}
{
    // 4g (e3): Lv2-3 古竜スピリットすべては相手の効果で手札/デッキに戻らない（Lv1・非古竜は戻る）
    const sLv2 = game("4g-lv2")
    const taji = putSpirit(sLv2, "p1", C_005, 2) // Lv2（古竜）
    const other = putSpirit(sLv2, "p1", VANILLA, 1) // 非古竜
    const opp = putSpirit(sLv2, "p2", VANILLA, 1)
    resolveAction(sLv2, "p2", opp, { type: "return", to: "hand", all: true })
    assert(sLv2.players.p1.field.spirits.some((sp) => sp.instanceId === taji.instanceId), "4g: Lv2古竜は手札に戻らない")
    assert(!sLv2.players.p1.field.spirits.some((sp) => sp.instanceId === other.instanceId), "4g: 非古竜は手札に戻る")
    resolveAction(sLv2, "p2", opp, { type: "return", to: "deckBottom", all: true })
    assert(sLv2.players.p1.field.spirits.some((sp) => sp.instanceId === taji.instanceId), "4g: Lv2古竜はデッキにも戻らない")

    const sLv1 = game("4g-lv1")
    const taji1 = putSpirit(sLv1, "p1", C_005, 1) // Lv1
    const opp2 = putSpirit(sLv1, "p2", VANILLA, 1)
    resolveAction(sLv1, "p2", opp2, { type: "return", to: "hand", count: 1 })
    assert(!sLv1.players.p1.field.spirits.some((sp) => sp.instanceId === taji1.instanceId), "4g: Lv1では耐性なし")
}

console.log("=== 5. BS48-065 天空勇士ハルシエシス (召喚条件・e1・e2 FW1-6・e3) ===")
{
    // 5a: 召喚条件（手札からは爪鳥1体以上が必要。オープン召喚時は召喚条件無視）
    const sHand = game("5a-hand")
    sHand.players.p1.hand.push(C_065)
    const errNo = handleAction(sHand, "p1", { type: "summon", handIndex: 0 })
    assert(errNo !== null, "5a: 爪鳥0体では手札から召喚できない")
    putSpirit(sHand, "p1", C_SOUCHO_SP, 1)
    const errOk = handleAction(sHand, "p1", { type: "summon", handIndex: 0 })
    assert(errOk === null && sHand.players.p1.field.ultimates.some((u) => u.cardId === C_065), `5a: 爪鳥1体いれば手札から召喚できる (${errOk})`)

    // 5b (e1 + e2 FW1-6): 創界神ホルスの【神技】でオープン → リザーブ+1（Q19556 召喚コスト支払い前）＆ 爪鳥0体でも召喚条件無視で召喚できる
    const sHorus = game("5b-horus", true)
    const horus = putGw(sHorus, "p1", GW_HORUS, 4)
    const attacker = putSpirit(sHorus, "p1", VANILLA, 1) // 爪鳥ではないスピリットでアタックしフラッシュに入る
    sHorus.players.p1.reserve = 1 // 召喚には1コスト+維持1コア=2必要 → +1コアが先に入れば2になり召喚可能（Q19556）
    sHorus.players.p1.deck.unshift(C_065, VANILLA, VANILLA, VANILLA)
    assert(handleAction(sHorus, "p1", { type: "nextPhase" }) === null, "5b: attack step")
    assert(handleAction(sHorus, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "5b: attack decl")
    assert(handleAction(sHorus, "p2", { type: "pass" }) === null, "5b: flash p2 pass")
    let err = handleAction(sHorus, "p1", { type: "activateAbility", instanceId: horus.instanceId, effectId: "BS47-X07-e2" })
    assert(err === null, `5b: ホルス【神技】使用 (${err})`)
    assert(sHorus.players.p1.reserve === 2, `5b: Q19556 召喚選択前にリザーブ+1 (got ${sHorus.players.p1.reserve})`)
    assert(sHorus.pendingChoice?.kind === "card", "5b: 爪鳥0体でもオープン召喚候補に BS48-065 が出る")
    err = handleAction(sHorus, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(err === null, `5b: BS48-065 を選択 (${err})`)
    if (sHorus.pendingChoice?.kind === "option") {
        err = handleAction(sHorus, "p1", { type: "resolveChoice", option: sHorus.pendingChoice.options![0]! })
        assert(err === null, `5b: 置くコア選択 (${err})`)
    }
    assert(sHorus.players.p1.field.ultimates.some((u) => u.cardId === C_065), "5b: 爪鳥0体でもオープンされた BS48-065 を召喚できた")
}
{
    // 5c (e2 FW1-6): 自分の緑1色アルティメットの効果でオープン → +1コア
    const sGreenUlt = game("5c-green-ult")
    const gUlt = putSpirit(sGreenUlt, "p1", D_GREEN_ULT, 1)
    sGreenUlt.players.p1.deck.unshift(C_065)
    const before = sGreenUlt.players.p1.reserve
    resolveAction(sGreenUlt, "p1", gUlt, { type: "revealOpen", count: 1 })
    assert(sGreenUlt.players.p1.reserve === before + 1, `5c: 自分の緑1色アルティメットの効果オープンで +1コア (diff=${sGreenUlt.players.p1.reserve - before})`)

    // 5c陰性: 2色アルティメット / 緑スピリット / 相手の緑1色アルティメット / ホルスの【神技】以外（通常オープン）→ 増えない
    const sDual = game("5c-dual")
    const dUlt = putSpirit(sDual, "p1", D_DUAL_ULT, 1)
    sDual.players.p1.deck.unshift(C_065)
    const bDual = sDual.players.p1.reserve
    resolveAction(sDual, "p1", dUlt, { type: "revealOpen", count: 1 })
    assert(sDual.players.p1.reserve === bDual, "5c: 2色アルティメットの効果では増えない")

    const sSp = game("5c-sp")
    const gSp = putSpirit(sSp, "p1", C_SOUCHO_SP, 1)
    sSp.players.p1.deck.unshift(C_065)
    const bSp = sSp.players.p1.reserve
    resolveAction(sSp, "p1", gSp, { type: "revealOpen", count: 1 })
    assert(sSp.players.p1.reserve === bSp, "5c: 緑スピリットの効果では増えない")

    const sOppUlt = game("5c-opp-ult")
    const oppUlt = putSpirit(sOppUlt, "p2", D_GREEN_ULT, 1)
    sOppUlt.players.p1.deck.unshift(C_065)
    const bOpp = sOppUlt.players.p1.reserve
    resolveAction(sOppUlt, "p2", oppUlt, { type: "revealOpen", from: "opponentDeck", count: 1 })
    assert(sOppUlt.players.p1.reserve === bOpp, "5c: 相手の緑1色アルティメットの効果では増えない")

    const sHorusNonSkill = game("5c-horus-nonskill")
    const horus2 = putGw(sHorusNonSkill, "p1", GW_HORUS, 6)
    sHorusNonSkill.players.p1.deck.unshift(C_065)
    const bH = sHorusNonSkill.players.p1.reserve
    resolveAction(sHorusNonSkill, "p1", horus2, { type: "revealOpen", count: 1 })
    assert(sHorusNonSkill.players.p1.reserve === bH, "5c: ホルスの【神技】以外の効果オープンでは増えない")
}
{
    // 5d (e3): Lv4 自分のアタックステップ、コスト5以上の爪鳥アルティメットのアタックで相手ライフ減 → さらに1点（重複しない）
    const attackAndTakeLife = (s: GameState, attackerId: string): void => {
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "attack step")
        assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "attack decl")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "flash1 p2")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "flash1 p1")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "takeLife")
    }

    // 自身（Lv4）のアタック → 計2点減
    const sSelf = game("5d-self")
    const h1 = putSpirit(sSelf, "p1", C_065, 3) // Lv4
    attackAndTakeLife(sSelf, h1.instanceId)
    assert(sSelf.players.p2.life === 3 && sSelf.players.p2.reserve === 12, `5d-self: 自身アタックでライフ5→3 (life=${sSelf.players.p2.life})`)

    // 2体 Lv4 でいても重複しない（計2点減）
    const sDup = game("5d-dup")
    const hA = putSpirit(sDup, "p1", C_065, 3)
    putSpirit(sDup, "p1", C_065, 3)
    attackAndTakeLife(sDup, hA.instanceId)
    assert(sDup.players.p2.life === 3, `5d-dup: 2体いても重複せずライフ5→3 (life=${sDup.players.p2.life})`)

    // 別のコスト5以上爪鳥アルティメット（BS47-078 コスト8・ダブルシンボル）のアタック → 通常2点+追加1点=計3点減
    const sOtherGood = game("5d-other-good")
    putSpirit(sOtherGood, "p1", C_065, 3)
    const ult8 = putSpirit(sOtherGood, "p1", C_SOUCHO_ULT8, 1)
    attackAndTakeLife(sOtherGood, ult8.instanceId)
    assert(sOtherGood.players.p2.life === 2, `5d-other-good: コスト8爪鳥アルティメット(2シンボル)でライフ5→2 (life=${sOtherGood.players.p2.life})`)

    // コスト4の爪鳥アルティメット → 追加なし（計1点減）
    const sCost4 = game("5d-cost4")
    putSpirit(sCost4, "p1", C_065, 3)
    const ult4 = putSpirit(sCost4, "p1", C_SOUCHO_ULT4, 1)
    attackAndTakeLife(sCost4, ult4.instanceId)
    assert(sCost4.players.p2.life === 4, `5d-cost4: コスト4では追加なし (life=${sCost4.players.p2.life})`)

    // 爪鳥でないコスト5アルティメット → 追加なし
    const sNoFam = game("5d-nofam")
    putSpirit(sNoFam, "p1", C_065, 3)
    const ultNo = putSpirit(sNoFam, "p1", C_OTHER_ULT5, 1)
    attackAndTakeLife(sNoFam, ultNo.instanceId)
    assert(sNoFam.players.p2.life === 4, `5d-nofam: 爪鳥でないアルティメットでは追加なし (life=${sNoFam.players.p2.life})`)

    // コスト5の爪鳥スピリット → 追加なし
    const sSp5 = game("5d-sp5")
    putSpirit(sSp5, "p1", C_065, 3)
    const sp5 = putSpirit(sSp5, "p1", D_SOUCHO_SP5, 1)
    attackAndTakeLife(sSp5, sp5.instanceId)
    assert(sSp5.players.p2.life === 4, `5d-sp5: スピリットでは追加なし (life=${sSp5.players.p2.life})`)

    // Lv3 では働かない
    const sLv3 = game("5d-lv3")
    const hLv3 = putSpirit(sLv3, "p1", C_065, 1) // Lv3
    attackAndTakeLife(sLv3, hLv3.instanceId)
    assert(sLv3.players.p2.life === 4, `5d-lv3: Lv3では追加なし (life=${sLv3.players.p2.life})`)
}

console.log("すべてのチェックに合格しました 🎉（part2204）")
