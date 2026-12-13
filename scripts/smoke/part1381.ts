// smoke パート1381（BS31 u19：F19 summon.fullReduction / F20 symbolWhenSummoning condition・fromHandOnly・nameIncludes配列OR / F21 opponentDeckMilled 4軸＋eventSourceAsTarget＋onAttack中断再開 / 065-1 reviveGroupAll Q5323・Q5324）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveCost,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { millDeck } from "../../server/src/logic/zones/mill"
import type { CardData } from "../../server/src/type"

const RYOKUCHOU = "BS31-061" // 緑鳥童子（コスト0・系統：闘神）
const PAGUGU = "BS31-062" // 仏師パググ（コスト1・軽減青1・系統：創手）
const SEIKAI = "BS31-064" // 青海童子（コスト3・系統：家臣・闘神・【粉砕】）
const BYAKKUU = "BS31-065" // 白空童子（コスト3・軽減青2・系統：家臣・闘神）
const YARISQUID = "BS31-066" // ヤリスキッド（コスト3・軽減青2・系統：異合・バニラ）
const SEKKEN = "BS31-067" // 赤剣明王（コスト4・軽減青2・系統：家臣・闘神・Lv2-3アタック時3枚破棄）
const CHISUI = "BS31-068" // 智水明王（コスト4・軽減青3・系統：家臣・闘神）
const MAGIC = "BS01-118" // コールオブロスト（マジック）
const VANILLA = "BS01-002" // ロクケラトプス（スピリット・非闘神）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RYOKUCHOU).name === "緑鳥童子", "BS31-061は緑鳥童子")
    assert(getCard(PAGUGU).name === "仏師パググ", "BS31-062は仏師パググ")
    assert(getCard(SEIKAI).name === "青海童子", "BS31-064は青海童子")
    assert(getCard(BYAKKUU).name === "白空童子", "BS31-065は白空童子")
    assert(getCard(YARISQUID).name === "ヤリスキッド" && getCard(YARISQUID).effects.length === 0, "BS31-066はヤリスキッド（バニラ）")
    assert(getCard(SEKKEN).name === "赤剣明王", "BS31-067は赤剣明王")
    assert(getCard(CHISUI).name === "智水明王", "BS31-068は智水明王")
    assert(getCard(MAGIC).type === "magic", "MAGICはマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s, { zone: "reserve" })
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

function setSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
}

console.log("=== 1. F19: summon.fullReduction（BS31-061 緑鳥童子） ===")
{
    // 効く: ソウルコアあり → 盤面シンボル0でも智水明王（コスト4・軽減青3）がコスト1＋維持1＝計2コアで召喚できる
    const s = game("u19-f19-ok")
    const ryoku = putSpirit(s, "p1", RYOKUCHOU, 1)
    setSoulCoreOn(s, "p1", ryoku)
    s.players.p1.reserve = 2 // 破壊時効果の解決時点ではリザーブ2コア（コスト1＋維持1）で足りる
    s.players.p1.hand = [CHISUI]
    const opp = putSpirit(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", ryoku.instanceId, "destroy", { sourcePid: "p2", sourceCardId: opp.cardId, sourceType: "spirit", sourceInstanceId: opp.instanceId })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CHISUI), "F19効く: ソウルコアありで軽減全満たし（計2コア）で智水明王を召喚できた")
    assert(s.players.p1.reserve === 1, `F19効く: コスト1＋維持1を支払い破壊された緑鳥童子の1コアが戻りリザーブ1（実際: ${s.players.p1.reserve}）`)

    // 効かない: ソウルコアなし → 通常軽減（シンボル0でコスト4＋維持1＝計5コア必要）なのでリザーブ2コアでは召喚できない
    const s2 = game("u19-f19-ng")
    const ryoku2 = putSpirit(s2, "p1", RYOKUCHOU, 1)
    s2.players.p1.reserve = 2
    s2.players.p1.hand = [CHISUI]
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    destroySpirit(s2, "p1", ryoku2.instanceId, "destroy", { sourcePid: "p2", sourceCardId: opp2.cardId, sourceType: "spirit", sourceInstanceId: opp2.instanceId })
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === CHISUI), "F19効かない: ソウルコアなしでは軽減全満たしにならずリザーブ2コアで召喚できない")
    assert(s2.players.p1.hand.includes(CHISUI), "F19効かない: 智水明王は手札に残る")
}

console.log("=== 2. F20: symbolWhenSummoning（BS31-062 仏師パググ：selfHasSoulCore / fromHandOnly / nameIncludes配列OR） ===")
{
    const s = game("u19-f20")
    const pagugu = putSpirit(s, "p1", PAGUGU, 1)
    // ソウルコアなし：仏師パググ本来の青1のみ
    assert(effectiveCost(s, "p1", getCard(CHISUI)) === 3, "F20効かない(ソウルコアなし): 智水明王は軽減1でコスト3")
    assert(effectiveCost(s, "p1", getCard(BYAKKUU)) === 2, "F20効かない(ソウルコアなし): 白空童子は軽減1でコスト2")

    // ソウルコアあり：手札から「明王」/「童子」を召喚するとき青シンボル+1（計青2）
    setSoulCoreOn(s, "p1", pagugu)
    assert(effectiveCost(s, "p1", getCard(CHISUI)) === 2, "F20効く(明王・手札): 智水明王は軽減2でコスト2")
    assert(effectiveCost(s, "p1", getCard(BYAKKUU)) === 1, "F20効く(童子・手札): 白空童子は軽減2でコスト1")

    // 対象外の名前（ヤリスキッド）には効かない
    assert(effectiveCost(s, "p1", getCard(YARISQUID)) === 2, "F20効かない(対象外名): ヤリスキッドは軽減1のままコスト2")

    // 手札以外（fromHand=false / origin:"trash"）には fromHandOnly: true により効かない
    assert(effectiveCost(s, "p1", getCard(CHISUI), false, [], false, false) === 3, "F20効かない(手札以外 fromHand=false): 智水明王はコスト3")
    assert(effectiveCost(s, "p1", getCard(CHISUI), false, [], false, true, false, "trash") === 3, "F20効かない(トラッシュ由来 origin=trash): 智水明王はコスト3")
}

console.log("=== 3a. F21: opponentDeckMilled（BS31-068 智水明王：byOwnEffectOnly / milledPick / ソウルコアあり盤面） ===")
{
    // 効く: 自分のアタックステップ、ソウルコアありの智水明王Lv2が場にいて、赤剣明王Lv2のアタック時3枚破棄でマジックが落ちる → コア+1
    const s = game("u19-f21-068-ok")
    s.phase = "attack"
    const chisui = putSpirit(s, "p1", CHISUI, 2)
    setSoulCoreOn(s, "p1", chisui)
    const sekken = putSpirit(s, "p1", SEKKEN, 2)
    s.players.p2.deck = [VANILLA, MAGIC, VANILLA, VANILLA, VANILLA]
    const beforeCores = chisui.cores + sekken.cores
    const res = handleAction(s, "p1", { type: "attack", instanceId: sekken.instanceId })
    assert(res === null, `アタック宣言が通る（実際: ${res}）`)
    assert(chisui.cores + sekken.cores === beforeCores + 1, `F21効く(068-2): マジック破棄でボイドからコア+1（前:${beforeCores} 後:${chisui.cores + sekken.cores}）`)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === chisui.instanceId, "ソウルコア位置は崩れない")

    // 効かない1: 破棄された3枚にマジックが無い（milledPick 不一致）
    const s2 = game("u19-f21-068-nomagic")
    s2.phase = "attack"
    const chisui2 = putSpirit(s2, "p1", CHISUI, 2)
    const sekken2 = putSpirit(s2, "p1", SEKKEN, 2)
    s2.players.p2.deck = [VANILLA, VANILLA, VANILLA, MAGIC, VANILLA]
    const before2 = chisui2.cores + sekken2.cores
    handleAction(s2, "p1", { type: "attack", instanceId: sekken2.instanceId })
    assert(chisui2.cores + sekken2.cores === before2, "F21効かない(milledPick): マジックが無ければコアは増えない")

    // 効かない2: 相手自身の効果で相手のデッキからマジックを破棄（byOwnEffectOnly 不一致）
    const s3 = game("u19-f21-068-selfmill")
    s3.phase = "attack"
    const chisui3 = putSpirit(s3, "p1", CHISUI, 2)
    s3.players.p2.deck = [MAGIC, MAGIC, MAGIC, VANILLA]
    const before3 = chisui3.cores
    millDeck(s3, "p2", 3, "p2")
    assert(chisui3.cores === before3, "F21効かない(byOwnEffectOnly): 相手の自爆破棄では発火しない")
}

console.log("=== 3b. F21: millSourceFilter / millSourceOnAttackOnly / eventSourceAsTarget / onAttack途中pendingChoice中断再開 ===")
{
    const TEST_WATCHER = "ZZ-TEST-U19-WATCHER"
    const TEST_SUSPEND_ATTACKER = "ZZ-TEST-U19-SUSPEND-ATK"
    const TEST_NON_TOSHIN_ATTACKER = "ZZ-TEST-U19-NONTOSHIN-ATK"

    const watcherCard: CardData = {
        ...getCard(CHISUI),
        cardId: TEST_WATCHER,
        name: "テスト監視スピリット",
        effects: [
            {
                id: "ZZ-WATCH-e1",
                kind: "fieldEvent",
                event: "opponentDeckMilled",
                levels: [1, 2, 3],
                byOwnEffectOnly: true,
                millSourceFilter: { family: "闘神" },
                millSourceOnAttackOnly: true,
                eventSourceAsTarget: true,
                action: { type: "refresh", eventTargetOnly: true },
            },
        ],
    }
    const suspendAttackerCard: CardData = {
        ...getCard(SEKKEN),
        cardId: TEST_SUSPEND_ATTACKER,
        name: "テスト中断アタック闘神",
        family: ["闘神"],
        effects: [
            {
                id: "ZZ-SUSP-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: {
                    type: "sequence",
                    actions: [
                        // 対話モードで対象選択の pendingChoice を挟んでから相手デッキを破棄する
                        { type: "destroy", count: 1, filter: { cost: { max: 10 } } },
                        { type: "discard", from: "deck", side: "opponent", count: 2 },
                    ],
                },
            },
        ],
    }
    const nonToshinAttackerCard: CardData = {
        ...getCard(VANILLA),
        cardId: TEST_NON_TOSHIN_ATTACKER,
        name: "テスト非闘神アタック",
        family: ["地竜"],
        effects: [
            {
                id: "ZZ-NONTOSHIN-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2, 3],
                optional: false,
                action: { type: "discard", from: "deck", side: "opponent", count: 2 },
            },
        ],
    }

    CARD_DB.set(TEST_WATCHER, watcherCard)
    CARD_DB.set(TEST_SUSPEND_ATTACKER, suspendAttackerCard)
    CARD_DB.set(TEST_NON_TOSHIN_ATTACKER, nonToshinAttackerCard)
    try {
        // 効く1: 通常 onAttack（赤剣明王・闘神） → eventSourceAsTarget で発生源だけが回復し、他の疲労スピリットは回復しない
        const s1 = game("u19-f21-onatk")
        s1.phase = "attack"
        putSpirit(s1, "p1", TEST_WATCHER, 1)
        const bystander = putSpirit(s1, "p1", VANILLA, 1)
        bystander.isRested = true
        const sekken = putSpirit(s1, "p1", SEKKEN, 2)
        handleAction(s1, "p1", { type: "attack", instanceId: sekken.instanceId })
        assert(!sekken.isRested, "F21効く(onAttack + eventSourceAsTarget): 赤剣明王のアタック時破棄で発生源が回復した")
        assert(bystander.isRested, "F21効く(eventSourceAsTarget): 発生源以外の疲労スピリットは回復しない")

        // 効く2: 【粉砕】（青海童子・闘神） → funsai:true 経由で byOnAttackEffect が立ち発生源が回復する
        const s2 = game("u19-f21-funsai")
        s2.phase = "attack"
        putSpirit(s2, "p1", TEST_WATCHER, 1)
        const seikai = putSpirit(s2, "p1", SEIKAI, 1)
        handleAction(s2, "p1", { type: "attack", instanceId: seikai.instanceId })
        assert(!seikai.isRested, "F21効く(【粉砕】): 青海童子の【粉砕】でも byOnAttackEffect が立ち発生源が回復した")

        // 効く3: onAttack が途中で pendingChoice を挟んで中断・再開したあとにデッキ破棄しても fromOnAttack が残る
        const s3 = game("u19-f21-suspend-resume")
        s3.interactiveTargets = true
        s3.phase = "attack"
        putSpirit(s3, "p1", TEST_WATCHER, 1)
        const atk = putSpirit(s3, "p1", TEST_SUSPEND_ATTACKER, 1)
        const oppA = putSpirit(s3, "p2", VANILLA, 1)
        putSpirit(s3, "p2", VANILLA, 1) // 候補2体にして pendingChoice を確実に立たせる
        const atkRes = handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
        assert(atkRes === null && s3.pendingChoice !== null, "中断確認: アタック時効果の途中で pendingChoice が立った")
        assert(atk.isRested, "中断時点ではまだ破棄していないため疲労のまま")
        const pickRes = handleAction(s3, "p1", { type: "resolveChoice", instanceId: oppA.instanceId })
        assert(pickRes === null, `対象トグル/選択成功（err=${pickRes}）`)
        if (s3.pendingChoice?.selectedIds) {
            assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "選択確定成功")
        }
        assert(s3.pendingChoice === null, `再開完了（pending=${s3.pendingChoice?.prompt}）`)
        assert(!atk.isRested, "F21効く(中断・再開): pendingChoice を跨いだあとのデッキ破棄でも fromOnAttack が生き続け発生源が回復した")

        // 効かない1: 非 onAttack（メインの直接 resolveAction による破棄） → millSourceOnAttackOnly で弾かれる
        const s4 = game("u19-f21-non-onatk")
        s4.phase = "attack"
        putSpirit(s4, "p1", TEST_WATCHER, 1)
        const sekken4 = putSpirit(s4, "p1", SEKKEN, 2)
        sekken4.isRested = true
        resolveAction(s4, "p1", sekken4, { type: "discard", from: "deck", side: "opponent", count: 2 })
        assert(sekken4.isRested, "F21効かない(millSourceOnAttackOnly): onAttack 以外のデッキ破棄では発火しない")

        // 効かない2: millSourceFilter 不一致（系統：闘神を持たないスピリットのアタック時破棄）
        const s5 = game("u19-f21-filter-ng")
        s5.phase = "attack"
        putSpirit(s5, "p1", TEST_WATCHER, 1)
        const nonToshin = putSpirit(s5, "p1", TEST_NON_TOSHIN_ATTACKER, 1)
        handleAction(s5, "p1", { type: "attack", instanceId: nonToshin.instanceId })
        assert(nonToshin.isRested, "F21効かない(millSourceFilter): 系統「闘神」を持たないスピリットでは発火しない")
    } finally {
        CARD_DB.delete(TEST_WATCHER)
        CARD_DB.delete(TEST_SUSPEND_ATTACKER)
        CARD_DB.delete(TEST_NON_TOSHIN_ATTACKER)
    }
}

console.log("=== 4. 065-1: reviveOnDestroy.reviveGroupAll（BS31-065 白空童子・Q5323・Q5324） ===")
{
    // 効く(非対話): 明王/童子2体が相手の効果で同時破壊 → 相手デッキ3枚破棄（1回だけ）で2体とも疲労状態で残る
    const s = game("u19-065-group-ok")
    const byakkuu = putSpirit(s, "p1", BYAKKUU, 1)
    const ryoku = putSpirit(s, "p1", RYOKUCHOU, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    const beforeDeck = s.players.p2.deck.length
    resolveAction(s, "p2", opp, { type: "destroy", count: 0, all: true, filter: { maxBp: 5000 } })
    assert(s.players.p2.deck.length === beforeDeck - 3, `065-1効く(Q5323): 同時破壊2体でも破棄は3枚1回だけ（実際: ${beforeDeck - s.players.p2.deck.length}枚）`)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === byakkuu.instanceId && x.isRested), "065-1効く: 白空童子が疲労状態で残る")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === ryoku.instanceId && x.isRested), "065-1効く: 緑鳥童子も疲労状態で残る")

    // 効く(対話・残す): 1ステップの option 確認が出て「残す」で3枚破棄・2体残留
    const s2 = game("u19-065-group-interactive-yes")
    s2.interactiveTargets = true
    const byakkuu2 = putSpirit(s2, "p1", BYAKKUU, 1)
    const ryoku2 = putSpirit(s2, "p1", RYOKUCHOU, 1)
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    const beforeDeck2 = s2.players.p2.deck.length
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 0, all: true, filter: { maxBp: 5000 } })
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.revivePickMany?.phase === "confirm", "065-1対話: 1ステップの確認(phase:confirm)が立つ")
    const yesRes = handleAction(s2, "p1", { type: "resolveChoice", option: "残す" })
    assert(yesRes === null, `065-1対話(残す)応答成功（err=${yesRes}）`)
    // 同時破壊の2体の復活順選択が立った場合は先頭から解決する
    while (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.[0] !== undefined) {
        assert(handleAction(s2, s2.pendingChoice.pid, { type: "resolveChoice", option: s2.pendingChoice.options[0] }) === null, "同時発揮順選択")
    }
    assert(s2.pendingChoice === null, `065-1対話(残す)完了（pending=${s2.pendingChoice?.prompt}）`)
    assert(s2.players.p2.deck.length === beforeDeck2 - 3, "065-1対話(残す): 相手デッキ3枚破棄")
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === byakkuu2.instanceId && x.isRested) && s2.players.p1.field.spirits.some((x) => x.instanceId === ryoku2.instanceId && x.isRested), "065-1対話(残す): 2体とも疲労状態で残る")

    // 効かない(対話・残さない): デッキ破棄せず2体とも破壊される
    const s3 = game("u19-065-group-interactive-no")
    s3.interactiveTargets = true
    putSpirit(s3, "p1", BYAKKUU, 1)
    putSpirit(s3, "p1", SEIKAI, 1)
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    const beforeDeck3 = s3.players.p2.deck.length
    resolveAction(s3, "p2", opp3, { type: "destroy", count: 0, all: true, filter: { maxBp: 5000 } })
    const noRes = handleAction(s3, "p1", { type: "resolveChoice", option: "残さない" })
    assert(noRes === null && s3.pendingChoice === null, `065-1対話(残さない)完了（err=${noRes} pending=${s3.pendingChoice?.prompt}）`)
    assert(s3.players.p2.deck.length === beforeDeck3, "065-1対話(残さない): 相手デッキは減らない")
    assert(s3.players.p1.field.spirits.length === 0, "065-1対話(残さない): 2体とも破壊される")

    // 効かない(Q5324: 相手デッキが2枚以下): コスト3枚を払えないため不発、2体とも破壊
    const s4 = game("u19-065-group-shortdeck")
    putSpirit(s4, "p1", BYAKKUU, 1)
    putSpirit(s4, "p1", RYOKUCHOU, 1)
    const opp4 = putSpirit(s4, "p2", VANILLA, 1)
    s4.players.p2.deck = [VANILLA, VANILLA]
    resolveAction(s4, "p2", opp4, { type: "destroy", count: 0, all: true, filter: { maxBp: 5000 } })
    assert(s4.players.p2.deck.length === 2, "065-1効かない(Q5324): 相手デッキ2枚以下では1枚も破棄しない")
    assert(s4.players.p1.field.spirits.length === 0, "065-1効かない(Q5324): コスト未払いで2体とも破壊される")
}

summary()
