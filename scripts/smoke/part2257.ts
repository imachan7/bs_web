// smoke パート2257（CB0911 p7：《煌臨》の条件が変わるカード6枚と部品4つ：F0911-2・F0911-7・F0911-10・F0911-29）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { symbolUnitsForInstance } from "../../shared/rules/symbols"

const ZIO_3 = "CB09-006" // 仮面ライダージオウ ［3］
const WOZ_2 = "CB09-010" // 仮面ライダーウォズ ［2］
const TRINITY = "CB09-030" // 仮面ライダージオウトリニティ
const SAGITTARIUS = "CB09-040" // サジタリウス・ゾディアーツ
const AGUMON_X = "CB11-X01" // アグモン -勇気の絆-
const GABUMON_X = "CB11-X02" // ガブモン -友情の絆-

const ZIO_II = "CB08-X02" // 仮面ライダージオウII（赤・コスト7・《煌臨：赤＆コスト5以上》）
const ZIO_II_2 = "CB09-026" // 仮面ライダージオウII ［2］（赤・コスト7・ジオウ）
const GEIZ_WIZ = "CB09-012" // 仮面ライダーゲイツ ウィザードアーマー（赤・コスト4・ゲイツ）
const GEIZ_REVIVE = "CB09-022" // 仮面ライダーゲイツリバイブ剛烈（赤・コスト6・ゲイツ）
const WOZ_X = "CB08-X01" // 仮面ライダーウォズ（緑・コスト6・ウォズ）
const LIBRA = "CB09-034" // リブラ・ゾディアーツ（紫・コスト4・ゾディアーツ）
const CANCER = "CB09-035" // キャンサー・ゾディアーツ（紫・コスト5・ゾディアーツ）
const AGUMON = "CB02-001" // アグモン（赤・コスト3）
const GABUMON = "CB02-011" // ガブモン（紫・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ARMOR_RED = "BS02-040" // 【装甲：赤】
const HEAVY_ARMOR_RED = "BS36-031" // 【重装甲：赤/黄】
const SUPER_ARMOR_RED = "BS25-033" // 【超装甲：赤/紫】
const FULL_IMMUNE = "BS04-043" // 相手のスピリット/マジックの効果を受けない
const REMAIN_SPIRIT = "BS40-RV009" // Lv2-3 破壊時 ターンに1回回復状態でフィールドに残る
const GW_ISIS = "BS45-X08" // 創界神イシス（【転神】テスト用の創界神ネクサス）

// まだ未実装の参照カード・複合名テスト用の仮カード（最後に CARD_DB から消す）
const DUMMY_NOVA = "ZZ-SAGITTARIUS-NOVA"
const DUMMY_TAICHI = "ZZ-TAICHI"
const DUMMY_YAMATO = "ZZ-YAMATO"
const DUMMY_GEIZ_WOZ = "ZZ-GEIZ-WOZ"
const DUMMY_BIG_AGUMON = "ZZ-BIG-AGUMON"

const DUMMY_CARDS: CardData[] = [
    {
        cardId: DUMMY_NOVA,
        name: "サジタリウス・ノヴァ",
        type: "spirit",
        colors: ["purple"],
        cost: 8,
        reduction: ["purple", "purple"],
        family: ["星魂", "光導"],
        levels: [{ level: 1, cores: 1, bp: 10000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "フラッシュ《煌臨：紫＆コスト6以上》『お互いのアタックステップ』",
        effects: [
            {
                id: `${DUMMY_NOVA}-e1`,
                kind: "kourin",
                levels: null,
                kourinKind: "normal",
                soul: "trash",
                onto: "spirit",
                filter: { color: "purple", cost: { min: 6 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
                from: ["hand"],
            },
        ],
    },
    {
        cardId: DUMMY_TAICHI,
        name: "八神 太一",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "CP",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: DUMMY_YAMATO,
        name: "石田 ヤマト",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "CP",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: DUMMY_GEIZ_WOZ,
        name: "仮面ライダーゲイツ＆ウォズ",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: DUMMY_BIG_AGUMON,
        name: "テストアグモン6",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["成長期"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of DUMMY_CARDS) CARD_DB.set(c.cardId, c)

function game(seed: string, phase: "main" | "attack" = "attack", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = false
    enableSoulCore(s)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field[fieldZoneOf(cardId)].push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function soulZone(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

function openAttackFlash(s: GameState, attackerId: string, priority: PlayerId = "p1"): void {
    s.phase = "attack"
    s.battle = {
        attackerPid: s.turnPlayer,
        attackerInstanceId: attackerId,
        blockerInstanceId: null,
        directed: false,
    }
    s.isFlashTiming = true
    s.priorityPlayer = priority
    s.flashCount = 0
}

try {
    console.log("=== 前提: 6枚と参照カードの機械確認 ===")
    {
        assert(getCard(ZIO_3).deckName === "仮面ライダージオウ ［3］", "CB09-006 は仮面ライダージオウ ［3］")
        assert(getCard(WOZ_2).deckName === "仮面ライダーウォズ ［2］", "CB09-010 は仮面ライダーウォズ ［2］")
        assert(getCard(TRINITY).name === "仮面ライダージオウトリニティ", "CB09-030 は仮面ライダージオウトリニティ")
        assert(getCard(SAGITTARIUS).name === "サジタリウス・ゾディアーツ", "CB09-040 はサジタリウス・ゾディアーツ")
        assert(getCard(AGUMON_X).name === "アグモン -勇気の絆-", "CB11-X01 はアグモン -勇気の絆-")
        assert(getCard(GABUMON_X).name === "ガブモン -友情の絆-", "CB11-X02 はガブモン -友情の絆-")
        assert(getCard(ZIO_II).name === "仮面ライダージオウII", "CB08-X02 は仮面ライダージオウII")
        assert(getCard(ZIO_II_2).cost >= 6 && getCard(ZIO_II_2).name.includes("ジオウ"), "CB09-026 はジオウ＆コスト6以上")
        assert(getCard(GEIZ_WIZ).name.includes("ゲイツ"), "CB09-012 はゲイツ")
        assert(getCard(WOZ_X).name.includes("ウォズ"), "CB08-X01 はウォズ")
        assert(getCard(LIBRA).name.includes("ゾディアーツ"), "CB09-034 はゾディアーツ")
        assert(getCard(AGUMON).cost === 3 && getCard(AGUMON).name.includes("アグモン"), "CB02-001 はコスト3アグモン")
        assert(getCard(GABUMON).cost === 3 && getCard(GABUMON).name.includes("ガブモン"), "CB02-011 はコスト3ガブモン")
    }

    console.log("=== 1. F0911-2（CB09-006・010）：[ソウルコア]のかわりに煌臨元スピリットの通常コア1個をトラッシュへ ===")
    {
        // 1a. 動く場面：自分のターン・Lv2 CB09-006・payTargetCore で払う / 通常払いの両方を選べる
        const s1 = game("f0911-2-pay-core")
        put(s1, "p1", ZIO_3, 2) // Lv2
        const host = put(s1, "p1", ZIO_II_2, 3) // 赤コスト7・通常コア3
        s1.players.p1.hand = [ZIO_II]
        s1.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(s1, host.instanceId, "p1")

        const opts = handUsageOptions(s1, "p1", 0).filter((o) => o.kind === "kourin")
        assert(opts.some((o) => o.label === "煌臨" && o.usable && o.action.payTargetCore === undefined), "通常煌臨の選択肢が出る")
        assert(opts.some((o) => o.label === "煌臨(コア)" && o.usable && o.action.payTargetCore === true), "煌臨(コア)の選択肢が出る")

        const aiMoves = enumerateLegalMoves(s1, "p1").map((m) => m.action)
        assert(aiMoves.some((m) => m.type === "kourin" && m.payTargetCore === true && m.targetInstanceId === host.instanceId), "AIがpayTargetCoreの手を選べる")

        const err = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId, payTargetCore: true })
        assert(err === null, `payTargetCore 煌臨成立: ${err}`)
        assert(host.cardId === ZIO_II, "ジオウIIが重なった")
        assert(host.cores === 2, `煌臨元の通常コア1個が減った: ${host.cores}`)
        assert(s1.players.p1.trashCores === 1, "トラッシュのコアが1増えた")
        assert(s1.players.p1.soulCore?.zone === "reserve", "[ソウルコア]はリザーブに残っている")

        // 1b. 同じ盤面で通常払い（payTargetCore なし）を選ぶと[ソウルコア]がトラッシュへ行く
        const s2 = game("f0911-2-pay-soul")
        put(s2, "p1", WOZ_2, 3) // CB09-010 Lv2 でも同じ付与が働く
        const host2 = put(s2, "p1", ZIO_II_2, 3)
        s2.players.p1.hand = [ZIO_II]
        s2.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(s2, host2.instanceId, "p1")

        const err2 = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId })
        assert(err2 === null, `通常払い煌臨成立: ${err2}`)
        assert(host2.cardId === ZIO_II, "ジオウIIが重なった")
        assert(host2.cores === 3, "通常払いでは煌臨元のコアは減らない")
        assert(soulZone(s2, "p1") === "trash", "通常払いでは[ソウルコア]がトラッシュへ動く")

        // CB09-010 Lv2 の付与だけでも、通常コア1個で《煌臨》できる
        const sWoz = game("010-e2")
        put(sWoz, "p1", WOZ_2, 3)
        const hostWoz = put(sWoz, "p1", ZIO_II_2, 3)
        sWoz.players.p1.hand = [ZIO_II]
        sWoz.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(sWoz, hostWoz.instanceId, "p1")
        assert(handleAction(sWoz, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostWoz.instanceId, payTargetCore: true }) === null, "CB09-010-e2：コア払いで煌臨できる")
        assert(hostWoz.cores === 2 && sWoz.players.p1.soulCore?.zone === "reserve", "CB09-010-e2：煌臨元のコア1個で払い、[ソウルコア]は使わない")

        // 1c. コア1個だけのスピリット：payTargetCore で《煌臨》でき、重ねた時点で消滅し煌臨時効果は出ない
        const s3 = game("f0911-2-deplete")
        put(s3, "p1", ZIO_3, 2)
        const host1 = put(s3, "p1", ZIO_II_2, 1) // 通常コア1個だけ
        s3.players.p1.hand = [ZIO_II]
        s3.players.p1.trashCards = [GEIZ_WIZ, WOZ_X] // 煌臨時の対象（仮面）
        s3.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(s3, host1.instanceId, "p1")

        // AI は消滅する煌臨を選ばない
        const aiDeplete = enumerateLegalMoves(s3, "p1").map((m) => m.action)
        assert(!aiDeplete.some((m) => m.type === "kourin" && m.payTargetCore === true && m.targetInstanceId === host1.instanceId), "AIは1コア消滅するpayTargetCoreを選ばない")

        const err3 = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host1.instanceId, payTargetCore: true })
        assert(err3 === null, `1コアでもpayTargetCore煌臨自体は成立: ${err3}`)
        assert(!s3.players.p1.field.spirits.some((sp) => sp.instanceId === host1.instanceId), "重ねた時点で消滅した")
        assert(s3.players.p1.trashCards.includes(ZIO_II), "重なったジオウIIがトラッシュに落ちた")
        assert(s3.players.p1.trashCards.includes(GEIZ_WIZ) && s3.players.p1.trashCards.includes(WOZ_X), "消滅したため煌臨時効果は出ていない")

        // 1d. 動かない場面：[ソウルコア]だけのスピリット / [ソウルコア]がトラッシュ（Q13665・Q13671）/ 相手ターン / Lv1 / 対象外カード名
        const sSoulOnly = game("f0911-2-soul-only")
        put(sSoulOnly, "p1", ZIO_3, 2)
        const hostSoul = put(sSoulOnly, "p1", ZIO_II_2, 1)
        sSoulOnly.players.p1.soulCore = { zone: "instance", instanceId: hostSoul.instanceId }
        sSoulOnly.players.p1.hand = [ZIO_II]
        openAttackFlash(sSoulOnly, hostSoul.instanceId, "p1")
        assert(handleAction(sSoulOnly, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostSoul.instanceId, payTargetCore: true }) !== null, "[ソウルコア]だけのスピリットはpayTargetCore不可")

        const sSoulTrash = game("f0911-2-soul-trash")
        put(sSoulTrash, "p1", ZIO_3, 2)
        const hostST = put(sSoulTrash, "p1", ZIO_II_2, 3)
        sSoulTrash.players.p1.soulCore = { zone: "trash" }
        sSoulTrash.players.p1.hand = [ZIO_II]
        openAttackFlash(sSoulTrash, hostST.instanceId, "p1")
        assert(handleAction(sSoulTrash, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostST.instanceId, payTargetCore: true }) !== null, "Q13665/Q13671：[ソウルコア]がトラッシュではpayTargetCore不可")

        const sOppTurn = game("f0911-2-opp-turn", "attack", "p2")
        put(sOppTurn, "p1", ZIO_3, 2)
        const hostOT = put(sOppTurn, "p1", ZIO_II_2, 3)
        const oppAtk = put(sOppTurn, "p2", VANILLA, 1)
        sOppTurn.players.p1.hand = [ZIO_II]
        openAttackFlash(sOppTurn, oppAtk.instanceId, "p1")
        assert(handleAction(sOppTurn, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOT.instanceId, payTargetCore: true }) !== null, "相手ターンはpayTargetCore不可")

        const sLv1 = game("f0911-2-lv1")
        put(sLv1, "p1", ZIO_3, 1) // Lv1
        const hostLv1 = put(sLv1, "p1", ZIO_II_2, 3)
        sLv1.players.p1.hand = [ZIO_II]
        openAttackFlash(sLv1, hostLv1.instanceId, "p1")
        assert(handleAction(sLv1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLv1.instanceId, payTargetCore: true }) !== null, "Lv1ではpayTargetCore不可")

        const sWrongName = game("f0911-2-wrong-name")
        put(sWrongName, "p1", ZIO_3, 2)
        const hostWN = put(sWrongName, "p1", ZIO_II_2, 3)
        sWrongName.players.p1.hand = [AGUMON_X] // ジオウ/ゲイツ/ウォズではない
        openAttackFlash(sWrongName, hostWN.instanceId, "p1")
        assert(handleAction(sWrongName, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostWN.instanceId, payTargetCore: true }) !== null, "対象外の名前のカードはpayTargetCore不可")

        // 1e. CB09-006-e1（アタック時：トラッシュの仮面→デッキ下で1ドロー）
        const s006 = game("cb09-006-e1")
        const zio = put(s006, "p1", ZIO_3, 1)
        s006.players.p1.trashCards = [GEIZ_WIZ, VANILLA]
        const hand0 = s006.players.p1.hand.length
        assert(handleAction(s006, "p1", { type: "attack", instanceId: zio.instanceId }) === null, "CB09-006アタック成立")
        assert(s006.players.p1.hand.length === hand0 + 1, "CB09-006-e1：仮面をデッキ下に戻して1ドロー")
        assert(!s006.players.p1.trashCards.includes(GEIZ_WIZ) && s006.players.p1.trashCards.includes(VANILLA), "仮面だけ戻し非仮面は残る")

        // 1f. CB09-010-e1（召喚時：トラッシュのジオウ→手札）＋不発（非ジオウのみ）
        const s010 = game("cb09-010-e1", "main")
        s010.players.p1.hand = [WOZ_2]
        s010.players.p1.trashCards = [ZIO_3, VANILLA]
        assert(handleAction(s010, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-010召喚成立")
        assert(s010.players.p1.hand.includes(ZIO_3) && s010.players.p1.trashCards.includes(VANILLA), "CB09-010-e1：ジオウを回収し非ジオウは残る")

        const s010No = game("cb09-010-e1-none", "main")
        s010No.players.p1.hand = [WOZ_2]
        s010No.players.p1.trashCards = [VANILLA]
        assert(handleAction(s010No, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-010召喚成立（不発側）")
        assert(s010No.players.p1.hand.length === 0 && s010No.players.p1.trashCards.includes(VANILLA), "ジオウが無ければ回収しない")
    }

    console.log("=== 2. F0911-7（CB09-030 仮面ライダージオウトリニティ）：下に重ねるカードの枠 ===")
    {
        // 2a. 動く場面（各枠1枚＝選ばせず自動処理・フィールドのコアはリザーブへ・トラッシュは takeFromTrash）
        const s1 = game("f0911-7-auto")
        const host = put(s1, "p1", ZIO_II_2, 2)
        const fieldGeiz = put(s1, "p1", GEIZ_WIZ, 2)
        s1.players.p1.trashCards = [WOZ_X]
        s1.players.p1.hand = [TRINITY]
        s1.players.p1.reserve = 5
        s1.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(s1, host.instanceId, "p1")

        const err = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
        assert(err === null, `トリニティ煌臨成立: ${err}`)
        assert(host.cardId === TRINITY, "トリニティが重なった")
        assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === fieldGeiz.instanceId), "場のゲイツが離れた")
        assert(s1.players.p1.trashCards.length === 0, "トラッシュのウォズが離れた")
        assert(s1.players.p1.reserve === 6, `場のゲイツの2コアがリザーブへ（5-ソウル1+2=6）: ${s1.players.p1.reserve}`)
        assert(soulZone(s1, "p1") === "trash", "[ソウルコア]はトラッシュへ")
        assert(
            (host.kourinOrigins ?? []).includes(ZIO_II_2) &&
                (host.kourinOrigins ?? []).includes(GEIZ_WIZ) &&
                (host.kourinOrigins ?? []).includes(WOZ_X),
            `煌臨元にジオウ・ゲイツ・ウォズが入った: ${JSON.stringify(host.kourinOrigins)}`,
        )

        // [ソウルコア]だけが載った「ゲイツ」も下に重なる（支払いで先に消滅しない）
        const sSc = game("f0911-7-soul-on-origin")
        const hostSc = put(sSc, "p1", ZIO_II_2, 2)
        const geizSc = put(sSc, "p1", GEIZ_WIZ, 1)
        sSc.players.p1.trashCards = [WOZ_X]
        sSc.players.p1.hand = [TRINITY]
        sSc.players.p1.soulCore = { zone: "instance", instanceId: geizSc.instanceId }
        openAttackFlash(sSc, hostSc.instanceId, "p1")
        const trashCoresBefore = sSc.players.p1.trashCores
        assert(handleAction(sSc, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostSc.instanceId }) === null, "[ソウルコア]だけのゲイツを使う煌臨")
        assert((hostSc.kourinOrigins?.length ?? 0) === 3 && sSc.players.p1.trashCards.length === 0, `ゲイツも下に重なる: ${JSON.stringify(hostSc.kourinOrigins)}`)
        assert(soulZone(sSc, "p1") === "trash" && sSc.players.p1.trashCores === trashCoresBefore + 1, "[ソウルコア]はトラッシュへ")

        // 2b. 対話選択：複数候補があるとき支払い前に選び、選び終わってから[ソウルコア]を払う（手札・手元も対象）
        const s2 = game("f0911-7-interactive")
        s2.interactiveTargets = true
        const host2 = put(s2, "p1", ZIO_II_2, 2)
        s2.players.p1.hand = [TRINITY, GEIZ_WIZ]
        s2.players.p1.tegamoto = [GEIZ_REVIVE, WOZ_2]
        s2.players.p1.trashCards = [WOZ_X]
        s2.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(s2, host2.instanceId, "p1")

        const err2 = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId })
        assert(err2 === null, `対話トリニティ開始: ${err2}`)
        assert(s2.pendingChoice !== null && s2.pendingChoice.prompt.includes("ゲイツ"), "1段目：ゲイツの選択待ち")
        assert(s2.players.p1.soulCore?.zone === "reserve", "選び終わる前は[ソウルコア]が動かない")

        assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }) === null, "ゲイツ選択")
        assert(s2.pendingChoice !== null && s2.pendingChoice.prompt.includes("ウォズ"), "2段目：ウォズの選択待ち")
        assert(s2.players.p1.soulCore?.zone === "reserve", "2段目でもまだ[ソウルコア]は動かない")

        assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }) === null, "ウォズ選択")
        assert(s2.pendingChoice === null, "選択完了")
        assert(host2.cardId === TRINITY && soulZone(s2, "p1") === "trash", "選び終わってから[ソウルコア]が動き煌臨完了")
        assert((host2.kourinOrigins?.length ?? 0) === 3, `煌臨元は3枚: ${host2.kourinOrigins?.length}`)

        // 2c. 動かない場面：片方欠け / 1枚で両方兼ねる / AIも手を出さない
        const sMiss = game("f0911-7-missing")
        const hostM = put(sMiss, "p1", ZIO_II_2, 2)
        sMiss.players.p1.hand = [TRINITY, GEIZ_WIZ] // ウォズ無し
        sMiss.players.p1.soulCore = { zone: "reserve" }
        openAttackFlash(sMiss, hostM.instanceId, "p1")
        assert(handleAction(sMiss, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostM.instanceId }) !== null, "ウォズが無ければ煌臨不可")
        assert(sMiss.players.p1.soulCore?.zone === "reserve", "不成立なので[ソウルコア]は動かない")
        assert(!enumerateLegalMoves(sMiss, "p1").some((m) => m.action.type === "kourin"), "AIも煌臨候補を出さない")

        const sDouble = game("f0911-7-single-both")
        const hostD = put(sDouble, "p1", ZIO_II_2, 2)
        sDouble.players.p1.hand = [TRINITY, DUMMY_GEIZ_WOZ] // 1枚で両方の文字を含むが2枠を兼ねない
        openAttackFlash(sDouble, hostD.instanceId, "p1")
        assert(handleAction(sDouble, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostD.instanceId }) !== null, "1枚でゲイツとウォズの両方は兼ねない")

        // 2d. CB09-030-e3（【煌臨中】Lv2-3 アタック時：赤シンボル3つ）
        const sSym = game("cb09-030-e3")
        const tri = put(sSym, "p1", TRINITY, 3) // Lv2
        tri.kourinOrigins = [ZIO_II_2, GEIZ_WIZ, WOZ_X]
        assert(handleAction(sSym, "p1", { type: "attack", instanceId: tri.instanceId }) === null, "トリニティがアタック")
        const syms = symbolUnitsForInstance(tri)
        assert(syms.length === 3 && syms.every((u) => u.length === 1 && u[0] === "red"), `CB09-030-e3：赤シンボル3つになった: ${JSON.stringify(syms)}`)

        // 2e. CB09-030-e2a / e2b（【煌臨中】相手による破壊/消滅時：煌臨元から3枚までノーコスト召喚）
        const sDes = game("cb09-030-e2a")
        const triD = put(sDes, "p1", TRINITY, 1)
        triD.kourinOrigins = [ZIO_II_2, GEIZ_WIZ, WOZ_X]
        // 相手の CB11-X01 アタックで破壊する（BP12000 <= 15000）
        const oppX1 = put(sDes, "p2", AGUMON_X, 1)
        sDes.turnPlayer = "p2"
        assert(handleAction(sDes, "p2", { type: "attack", instanceId: oppX1.instanceId }) === null, "相手がアグモンXでアタックしてトリニティを破壊")
        assert(sDes.players.p1.field.spirits.length >= 1, `CB09-030-e2a：破壊時に煌臨元から召喚された: ${sDes.players.p1.field.spirits.map((x) => x.cardId)}`)

        const sVan = game("cb09-030-e2b")
        const triV = put(sVan, "p1", TRINITY, 1)
        triV.kourinOrigins = [ZIO_II_2, GEIZ_WIZ]
        // 相手の CB11-X02 煌臨時でコアを取って消滅させる
        const oppGab = put(sVan, "p2", GABUMON, 1)
        sVan.players.p2.life = 3
        sVan.players.p2.hand = [GABUMON_X]
        sVan.turnPlayer = "p2"
        openAttackFlash(sVan, oppGab.instanceId, "p2")
        assert(handleAction(sVan, "p2", { type: "kourin", handIndex: 0, targetInstanceId: oppGab.instanceId }) === null, "相手がガブモンX煌臨時でトリニティを消滅")
        assert(sVan.players.p1.field.spirits.length >= 1, `CB09-030-e2b：消滅時に煌臨元から召喚された: ${sVan.players.p1.field.spirits.map((x) => x.cardId)}`)
    }

    console.log("=== 3. F0911-10（CB09-040 サジタリウス・ゾディアーツ）：このステップでも重ねられる ===")
    {
        // 3a. 動く場面：自分のメインステップ・Lv2 CB09-040 に仮カード「サジタリウス・ノヴァ」（アタックステップ煌臨）を重ねる
        const s1 = game("f0911-10-ok", "main", "p1")
        const sag = put(s1, "p1", SAGITTARIUS, 2) // Lv2
        const otherPurple6 = put(s1, "p1", CANCER, 2) // コスト5（仮にコスト6でも付与が無い）
        s1.players.p1.hand = [DUMMY_NOVA]
        s1.players.p1.soulCore = { zone: "reserve" }

        const aiMoves = enumerateLegalMoves(s1, "p1").map((m) => m.action)
        assert(aiMoves.some((m) => m.type === "kourin" && m.targetInstanceId === sag.instanceId), "AIがメインステップ煌臨を選べる")
        assert(!aiMoves.some((m) => m.type === "kourin" && m.targetInstanceId === otherPurple6.instanceId), "付与の無い別スピリットは候補にならない")

        const err = handleAction(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sag.instanceId })
        assert(err === null, `メインステップ煌臨成立: ${err}`)
        assert(sag.cardId === DUMMY_NOVA, "サジタリウス・ノヴァが重なった")
        assert(soulZone(s1, "p1") === "trash", "Q13728/Q13729：[ソウルコア]は通常どおりトラッシュに置く")

        // 3b. 動かない場面：Lv1 / 相手メインステップ / 対象外カード名 / [ソウルコア]がトラッシュ
        const sLv1 = game("f0911-10-lv1", "main", "p1")
        const sag1 = put(sLv1, "p1", SAGITTARIUS, 1) // Lv1
        sLv1.players.p1.hand = [DUMMY_NOVA]
        assert(handleAction(sLv1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sag1.instanceId }) !== null, "Lv1ではメインステップ煌臨不可")

        const sOpp = game("f0911-10-opp", "main", "p2")
        const sagO = put(sOpp, "p1", SAGITTARIUS, 2)
        sOpp.players.p1.hand = [DUMMY_NOVA]
        assert(handleAction(sOpp, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sagO.instanceId }) !== null, "相手のメインステップでは不可")

        const sWrong = game("f0911-10-wrong", "main", "p1")
        const sagW = put(sWrong, "p1", SAGITTARIUS, 2)
        sWrong.players.p1.hand = [GABUMON_X] // サジタリウス・ノヴァではない
        assert(handleAction(sWrong, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sagW.instanceId }) !== null, "別名の煌臨カードはメインステップ不可")

        const sNoSoul = game("f0911-10-nosoul", "main", "p1")
        const sagNS = put(sNoSoul, "p1", SAGITTARIUS, 2)
        sNoSoul.players.p1.soulCore = { zone: "trash" }
        sNoSoul.players.p1.hand = [DUMMY_NOVA]
        assert(handleAction(sNoSoul, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sagNS.instanceId }) !== null, "Q13728/Q13729：[ソウルコア]がトラッシュでは不可")

        // 3c. CB09-040-e1（召喚時：2枚ドロー後、手札/トラッシュのゾディアーツ1枚を1コスト払って召喚できる）
        const sE1 = game("cb09-040-e1", "main", "p1")
        sE1.players.p1.hand = [SAGITTARIUS]
        sE1.players.p1.trashCards = [LIBRA, VANILLA]
        sE1.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        sE1.players.p1.reserve = 10
        assert(handleAction(sE1, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-040召喚成立")
        assert(sE1.players.p1.hand.length === 2, "まず2枚ドローした")
        assert(sE1.players.p1.field.spirits.some((sp) => sp.cardId === LIBRA), "トラッシュからゾディアーツを1コスト払って召喚した")
        assert(!sE1.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "非ゾディアーツは召喚されない")

        // 不発側：ゾディアーツが無いときはドローだけして終わる
        const sE1No = game("cb09-040-e1-no", "main", "p1")
        sE1No.players.p1.hand = [SAGITTARIUS]
        sE1No.players.p1.trashCards = [VANILLA]
        sE1No.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        assert(handleAction(sE1No, "p1", { type: "summon", handIndex: 0 }) === null, "CB09-040召喚成立（ゾディアーツ無し）")
        assert(sE1No.players.p1.hand.length === 2 && sE1No.players.p1.field.spirits.length === 1, "ゾディアーツが無ければドローのみ")
    }

    console.log("=== 4. F0911-29（CB11-X01・X02）：soulWhen（treatAsPlaced・条件無視・ライフ3以下）とカード効果 ===")
    {
        // 4a. 動く場面：ライフ3以下・[ソウルコア]がトラッシュ・コスト3アグモン／ガブモンへ条件無視で重ねる（Q14016・Q14020）
        const sX1 = game("f0911-29-x01")
        sX1.players.p1.life = 3
        sX1.players.p1.soulCore = { zone: "trash" }
        const agu = put(sX1, "p1", AGUMON, 2) // コスト3（通常条件コスト6以上を満たさない）
        sX1.players.p1.hand = [AGUMON_X]
        openAttackFlash(sX1, agu.instanceId, "p1")

        assert(enumerateLegalMoves(sX1, "p1").some((m) => m.action.type === "kourin" && m.action.targetInstanceId === agu.instanceId), "AIがライフ3以下・トラッシュSCのX01煌臨を選べる")
        assert(handleAction(sX1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: agu.instanceId }) === null, "X01 soulWhen煌臨成立")
        assert(agu.cardId === AGUMON_X && sX1.players.p1.soulCore?.zone === "trash", "Q14016：トラッシュの[ソウルコア]のまま重なった")

        const sX2 = game("f0911-29-x02")
        sX2.players.p1.life = 3
        sX2.players.p1.soulCore = { zone: "trash" }
        const gab = put(sX2, "p1", GABUMON, 2) // コスト3
        sX2.players.p1.hand = [GABUMON_X]
        openAttackFlash(sX2, gab.instanceId, "p1")
        assert(handleAction(sX2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: gab.instanceId }) === null, "X02 soulWhen煌臨成立")
        assert(gab.cardId === GABUMON_X && sX2.players.p1.soulCore?.zone === "trash", "Q14020：トラッシュの[ソウルコア]のまま重なった")

        // 4b. 対話選択：通常条件も soulWhen も満たす重ね先では「トラッシュに置いたものとして重ねる」と「トラッシュに置く」を選べる
        const sBoth = game("f0911-29-both")
        sBoth.interactiveTargets = true
        sBoth.players.p1.life = 3
        sBoth.players.p1.soulCore = { zone: "reserve" }
        const bigAgu = put(sBoth, "p1", DUMMY_BIG_AGUMON, 2)
        sBoth.players.p1.hand = [AGUMON_X]
        openAttackFlash(sBoth, bigAgu.instanceId, "p1")
        assert(handleAction(sBoth, "p1", { type: "kourin", handIndex: 0, targetInstanceId: bigAgu.instanceId }) === null, "両対応で選択待ちへ")
        assert(
            Boolean(
                sBoth.pendingChoice?.options?.includes("トラッシュに置いたものとして重ねる") &&
                    sBoth.pendingChoice?.options?.includes("トラッシュに置く"),
            ),
            `2通りの支払い選択肢が出る: ${JSON.stringify(sBoth.pendingChoice?.options)}`,
        )
        assert(handleAction(sBoth, "p1", { type: "resolveChoice", option: "トラッシュに置いたものとして重ねる" }) === null, "置いたものとしてを選択")
        assert(bigAgu.cardId === AGUMON_X && sBoth.players.p1.soulCore?.zone === "reserve", "[ソウルコア]は動かず重なった")

        // 4c. 動かない場面：ライフ4 / 非アグモン低コスト / メインステップ / ライフ3・トラッシュSCで通常条件のみ（非アグモン）
        const sLife4 = game("f0911-29-life4")
        sLife4.players.p1.life = 4
        const agu4 = put(sLife4, "p1", AGUMON, 2)
        sLife4.players.p1.hand = [AGUMON_X]
        openAttackFlash(sLife4, agu4.instanceId, "p1")
        assert(handleAction(sLife4, "p1", { type: "kourin", handIndex: 0, targetInstanceId: agu4.instanceId }) !== null, "ライフ4では条件無視できない")

        const sNonAgu = game("f0911-29-nonagu")
        sNonAgu.players.p1.life = 3
        const van = put(sNonAgu, "p1", VANILLA, 2)
        sNonAgu.players.p1.hand = [AGUMON_X]
        openAttackFlash(sNonAgu, van.instanceId, "p1")
        assert(handleAction(sNonAgu, "p1", { type: "kourin", handIndex: 0, targetInstanceId: van.instanceId }) !== null, "アグモン以外には条件無視できない")

        const sMain = game("f0911-29-main", "main", "p1")
        sMain.players.p1.life = 3
        const aguM = put(sMain, "p1", AGUMON, 2)
        sMain.players.p1.hand = [AGUMON_X]
        assert(handleAction(sMain, "p1", { type: "kourin", handIndex: 0, targetInstanceId: aguM.instanceId }) !== null, "タイミングは通常どおり（メイン不可）")

        // 4d. CB11-X01-e2a / e2b（八神 太一 の有無・貫通・Q14017 フィールドに残る・Q14018 転神創界神は対象外）＋ e3（ライフバーン）
        // 太一無し：装甲：赤には防がれる
        const sNoTai = game("cb11-x01-no-taichi")
        const x1No = put(sNoTai, "p1", AGUMON_X, 3) // Lv2
        const oppArmor = put(sNoTai, "p2", ARMOR_RED, 1)
        assert(handleAction(sNoTai, "p1", { type: "attack", instanceId: x1No.instanceId }) === null, "太一無しでX01アタック")
        assert(sNoTai.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "太一無しでは【装甲：赤】を貫通しない")

        // 太一有り：【装甲：赤】・無名耐性を貫通、【重装甲】【超装甲】には防がれる
        const sTai = game("cb11-x01-taichi-pierce")
        put(sTai, "p1", DUMMY_TAICHI, 0)
        const x1T = put(sTai, "p1", AGUMON_X, 3) // Lv2（e3 も発火）
        const oppArm = put(sTai, "p2", ARMOR_RED, 1)
        const oppHeavy = put(sTai, "p2", HEAVY_ARMOR_RED, 2)
        const oppSuper = put(sTai, "p2", SUPER_ARMOR_RED, 2)
        const life0 = sTai.players.p2.life
        assert(handleAction(sTai, "p1", { type: "attack", instanceId: x1T.instanceId }) === null, "太一有りでX01アタック")
        assert(!sTai.players.p2.field.spirits.some((sp) => sp.instanceId === oppArm.instanceId), "太一有りで【装甲：赤】を貫通破壊")
        assert(sTai.players.p2.field.spirits.some((sp) => sp.instanceId === oppHeavy.instanceId), "【重装甲】には防がれる")
        assert(sTai.players.p2.field.spirits.some((sp) => sp.instanceId === oppSuper.instanceId), "【超装甲】には防がれる")
        assert(sTai.players.p2.life === life0 - 1, "CB11-X01-e3：自分のアタック中に相手スピリット破壊で相手ライフ1をリザーブへ")

        // Q14017：太一有りでも「フィールドに残る」は働く
        const sQ14017 = game("cb11-x01-q14017")
        put(sQ14017, "p1", DUMMY_TAICHI, 0)
        const x1Rem = put(sQ14017, "p1", AGUMON_X, 1)
        const oppRem = put(sQ14017, "p2", REMAIN_SPIRIT, 2) // Lv2: 破壊時ターンに1回フィールドに残る
        assert(handleAction(sQ14017, "p1", { type: "attack", instanceId: x1Rem.instanceId }) === null, "Q14017 X01アタック")
        assert(sQ14017.players.p2.field.spirits.some((sp) => sp.instanceId === oppRem.instanceId), "Q14017：太一有りでも破壊後「フィールドに残る」は働く")

        // Q14018：【転神】した創界神ネクサスは対象にならない
        const sQ14018 = game("cb11-x01-q14018")
        put(sQ14018, "p1", DUMMY_TAICHI, 0)
        const x1Ten = put(sQ14018, "p1", AGUMON_X, 1)
        const oppGw = put(sQ14018, "p2", GW_ISIS, 2)
        oppGw.tenshin = { bp: 5000, until: "turn" }
        assert(handleAction(sQ14018, "p1", { type: "attack", instanceId: x1Ten.instanceId }) === null, "Q14018 X01アタック")
        assert(sQ14018.players.p2.field.grandwalkers.some((n) => n.instanceId === oppGw.instanceId), "Q14018：【転神】中の創界神ネクサスは対象にならない")

        // 無名耐性（BS04-043）を太一有り煌臨時（e2a）で貫通破壊
        const sFull = game("cb11-x01-e2a-full")
        put(sFull, "p1", DUMMY_TAICHI, 0)
        sFull.players.p1.life = 3
        const aguF = put(sFull, "p1", AGUMON, 2)
        sFull.players.p1.hand = [AGUMON_X]
        const oppFull = put(sFull, "p2", FULL_IMMUNE, 1)
        openAttackFlash(sFull, aguF.instanceId, "p1")
        assert(handleAction(sFull, "p1", { type: "kourin", handIndex: 0, targetInstanceId: aguF.instanceId }) === null, "太一有りX01煌臨")
        assert(!sFull.players.p2.field.spirits.some((sp) => sp.instanceId === oppFull.instanceId), "e2a：無名耐性も貫通して破壊")

        // 4e. CB11-X02-e2（煌臨時：3個まで別々のスピリットからトラッシュへ＋石田 ヤマト有りのみターン1回ボイドへ・無しは回数消費しない）
        const sX2e2 = game("cb11-x02-e2")
        sX2e2.players.p1.life = 3
        const gab1 = put(sX2e2, "p1", GABUMON, 2)
        const gab2 = put(sX2e2, "p1", GABUMON, 2)
        sX2e2.players.p1.hand = [GABUMON_X, GABUMON_X]
        const oppA = put(sX2e2, "p2", VANILLA, 2)
        const oppB = put(sX2e2, "p2", VANILLA, 2)
        sX2e2.players.p2.trashCores = 3
        sX2e2.players.p2.soulCore = { zone: "trash" } // ソウルコアはボイドに置かない
        openAttackFlash(sX2e2, gab1.instanceId, "p1")

        // 1回目：石田 ヤマト無し → 相手フィールドから3個トラッシュへ、ボイドへは置かない
        assert(handleAction(sX2e2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: gab1.instanceId }) === null, "X02 1回目煌臨（ヤマト無し）")
        assert(oppA.cores + oppB.cores === 1, `別々のカードから合計3個取った: ${oppA.cores}+${oppB.cores}`)
        assert(sX2e2.players.p2.trashCores === 6, `ヤマト無しなのでボイドに置かずトラッシュ6のまま: ${sX2e2.players.p2.trashCores}`)

        // 2回目：石田 ヤマトを置いて2体目に煌臨 → 回数は使っていないので2個ボイドへ（ソウルコアは残る）
        put(sX2e2, "p1", DUMMY_YAMATO, 0)
        sX2e2.priorityPlayer = "p1"
        assert(handleAction(sX2e2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: gab2.instanceId }) === null, "X02 2回目煌臨（ヤマト有り）")
        assert(sX2e2.players.p2.trashCores === 5, `ヤマト有りで通常コア2個をボイドへ（6+1-2=5）: ${sX2e2.players.p2.trashCores}`)
        assert(sX2e2.players.p2.soulCore?.zone === "trash", "相手トラッシュの[ソウルコア]はボイドに置かれない")

        // 4f. CB11-X02-e3（フラッシュ：Lv2-3 アタック中・手札1枚破棄して回復）
        const sX2e3 = game("cb11-x02-e3")
        const x2Atk = put(sX2e3, "p1", GABUMON_X, 3) // Lv2
        sX2e3.players.p1.hand = [VANILLA]
        assert(handleAction(sX2e3, "p1", { type: "attack", instanceId: x2Atk.instanceId }) === null, "X02アタック")
        assert(x2Atk.isRested === true, "アタックで疲労状態")
        sX2e3.priorityPlayer = "p1"
        sX2e3.isFlashTiming = true
        assert(handleAction(sX2e3, "p1", { type: "activateAbility", instanceId: x2Atk.instanceId, effectId: "CB11-X02-e3" }) === null, "CB11-X02-e3発動")
        assert(x2Atk.isRested === false, "手札1枚破棄して回復した")
        assert(sX2e3.players.p1.hand.length === 0 && sX2e3.players.p1.trashCards.includes(VANILLA), "手札1枚がトラッシュに破棄された")
    }

    console.log("ALL PASSED")
} finally {
    for (const c of DUMMY_CARDS) CARD_DB.delete(c.cardId)
}
