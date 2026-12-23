// smoke パート1466（BS34 u02：F3 pay のソウルコア移動発火・N4 一騎打の自分指定・F36 バースト解決中のライフ3扱い）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const SUIHA = "BS34-003" // 弩弓竜スイハ（赤・コスト3）
const GOUJIN = "BS34-005" // 暴武将ゴウジン（赤・コスト4）
const SUOU = "BS34-006" // 武者法師スオウ（赤・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const IKKIDACHI_OPP = "BS33-004" // 既存の一騎打スピリット
const RED_SBURST = "BS34-058" // 赤Sバースト
const RED_MAGIC = "BS01-120" // フレイムダンス（赤・フラッシュマジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SUIHA).name === "弩弓竜スイハ" && getCard(SUIHA).type === "spirit", "SUIHAは弩弓竜スイハ")
    assert(getCard(GOUJIN).name === "暴武将ゴウジン" && getCard(GOUJIN).type === "spirit", "GOUJINは暴武将ゴウジン")
    assert(getCard(SUOU).name === "武者法師スオウ" && getCard(SUOU).type === "spirit", "SUOUは武者法師スオウ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(IKKIDACHI_OPP).type === "spirit", "IKKIDACHI_OPPはスピリット")
    assert(getCard(RED_SBURST).colors.includes("red"), "RED_SBURSTは赤")
    assert(getCard(RED_MAGIC).type === "magic" && getCard(RED_MAGIC).colors.includes("red"), "RED_MAGICは赤マジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    enableSoulCore(s)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F3（BS34-003 弩弓竜スイハ）：動く場面（起導でトラッシュに置いたソウルコアを置き直す） ===")
{
    const s = game("1466-f3-ok")
    const suiha = put(s, "p1", SUIHA, 1)
    const suou = put(s, "p1", SUOU, 1)
    // スオウにソウルコアを置く（計2コア）
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: suou.instanceId })
    placeBurst(s, "p1", RED_SBURST)
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: suou.instanceId })
    assert(
        s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === suiha.instanceId,
        "起導のソウルコア移動で soulCorePlaced が発火し、バースト解決後にスイハへ置き直される",
    )
    assert(suiha.cores === 2, "スイハのコアが1→2になる")
}

console.log("=== 2. F3（BS34-003 弩弓竜スイハ）：動かない場面（マジックのコスト支払い・同ターン2回目） ===")
{
    const COST3_MAGIC = "TEST-1466-MAGIC"
    CARD_DB.set(COST3_MAGIC, {
        ...getCard(RED_MAGIC),
        cardId: COST3_MAGIC,
        name: "テスト赤フラッシュ",
        cost: 3,
        reduction: [],
        flash: true,
        effects: [{ id: `${COST3_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
    })
    try {
        const s = game("1466-f3-ng")
        const suiha = put(s, "p1", SUIHA, 1)
        const atk = put(s, "p1", VANILLA, 1)
        s.players.p1.hand.push(COST3_MAGIC)
        handleAction(s, "p1", { type: "nextPhase" }) // attack
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p2", { type: "pass" })
        const err = act(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, paySoulCoreFromReserve: true })
        assert(err === null, `マジックをソウルコア払いで使用できる（err=${err}）`)
        assert(s.players.p1.soulCore?.zone === "trash", "マジックのコスト支払いでトラッシュに置かれたソウルコアはスイハに動かない")
        assert(suiha.cores === 1, "スイハのコアは1のまま")
    } finally {
        CARD_DB.delete(COST3_MAGIC)
    }
}

console.log("=== 3. N4（BS34-005 暴武将ゴウジン）：動く場面（対話・非対話とも持ち主が相手スピリットを指定して単独破壊→2ドロー） ===")
{
    const BIG_ID = "TEST-1466-BIG"
    CARD_DB.set(BIG_ID, {
        ...getCard(VANILLA),
        cardId: BIG_ID,
        name: "テスト大型",
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        effects: [],
    })
    try {
        // 対話モード：指定者が p1（持ち主）になること
        const s1 = game("1466-n4-interactive", true)
        put(s1, "p1", GOUJIN, 2) // Lv2 BP5000
        const weak = put(s1, "p2", VANILLA, 1) // BP1000
        put(s1, "p2", BIG_ID, 1) // BP8000
        const handBefore1 = s1.players.p1.hand.length
        handleAction(s1, "p1", { type: "endTurn" })
        assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p1", "一騎打の指定者が相手でなく持ち主（p1）になる")
        handleAction(s1, "p1", { type: "resolveChoice", instanceId: weak.instanceId })
        assert(s1.players.p2.field.spirits.length === 1, "指定した弱い相手スピリットだけが破壊された")
        assert(s1.players.p1.field.spirits.length === 1, "ゴウジンは残る")
        assert(s1.players.p1.hand.length === handBefore1 + 2, "単独破壊で2枚ドローする")

        // 非対話モード：持ち主に有利な弱い相手を自動指定すること
        const s2 = game("1466-n4-auto", false)
        put(s2, "p1", GOUJIN, 2) // Lv2 BP5000
        put(s2, "p2", VANILLA, 1) // BP1000
        put(s2, "p2", BIG_ID, 1) // BP8000
        const handBefore2 = s2.players.p1.hand.length
        handleAction(s2, "p1", { type: "endTurn" })
        assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]?.cardId === BIG_ID, "非対話でも勝てる相手（BP1000）を自動指定して破壊する")
        assert(s2.players.p1.hand.length === handBefore2 + 2, "非対話でも2枚ドローする")
    } finally {
        CARD_DB.delete(BIG_ID)
    }
}

console.log("=== 4. N4（BS34-005 暴武将ゴウジン）：動かない場面（相手の一騎打の指定者は変わらない・アルティメット指定不可） ===")
{
    const ULT_ID = "TEST-1466-ULT"
    CARD_DB.set(ULT_ID, {
        ...getCard(VANILLA),
        cardId: ULT_ID,
        name: "テストアルティメット",
        type: "ultimate",
        levels: [{ level: 3, cores: 1, bp: 1000 }],
        effects: [],
    } as never)
    try {
        // 相手の一騎打は自分のゴウジンで変わらない（指定者は p1 のまま＝受け手）
        const s = game("1466-n4-opp", true)
        put(s, "p1", GOUJIN, 1) // Lv1（一騎打は未発揮、005-1のみ有効）
        put(s, "p1", VANILLA, 1)
        put(s, "p2", IKKIDACHI_OPP, 2)
        // p2 のターンにしてからエンド→p1 のスタートステップで p2 の一騎打が発揮
        handleAction(s, "p1", { type: "endTurn" })
        handleAction(s, "p2", { type: "endTurn" })
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "相手の一騎打の指定者は相手（p2）にならず通常どおり受け手（p1）")

        // 相手場にアルティメットだけなら一騎打は指定候補なし
        const sU = game("1466-n4-ult", false)
        put(sU, "p1", GOUJIN, 2)
        sU.players.p2.field.ultimates.push(createInstance(ULT_ID, sU.turn, 1))
        refreshLevelAsOverrides(sU)
        const handBefore = sU.players.p1.hand.length
        handleAction(sU, "p1", { type: "endTurn" })
        assert(sU.players.p2.field.ultimates.length === 1 && sU.players.p1.hand.length === handBefore, "相手のアルティメットは一騎打で指定できない")
    } finally {
        CARD_DB.delete(ULT_ID)
    }
}

console.log("=== 5. F36（BS34-006 武者法師スオウ）：動く場面（ライフ4＋スオウ消滅でもライフ3扱いで召喚）＆別発生源に引き継がない ===")
{
    const SD_BURST = "TEST-1466-SD-BURST"
    const NON_SD_BURST = "TEST-1466-OTHER-BURST"
    CARD_DB.set(SD_BURST, {
        ...getCard(VANILLA),
        cardId: SD_BURST,
        name: "テスト・ソウルドラゴン",
        colors: ["red"],
        family: ["主君", "武竜"],
        effects: [
            {
                id: `${SD_BURST}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                sBurst: true,
                condition: { ownLifeAtMost: 3 },
                action: { type: "summon", from: "burst" },
            },
            {
                id: `${SD_BURST}-e2`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: {
                    type: "if",
                    cond: { count: "ownLife", atMost: 3 },
                    then: { type: "draw", count: 2 },
                },
            },
        ],
    })
    CARD_DB.set(NON_SD_BURST, {
        ...getCard(VANILLA),
        cardId: NON_SD_BURST,
        name: "テスト・別名ドラゴン",
        colors: ["red"],
        effects: [
            {
                id: `${NON_SD_BURST}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                sBurst: true,
                condition: { ownLifeAtMost: 3 },
                action: { type: "summon", from: "burst" },
            },
        ],
    })
    try {
        // 動く場面：実ライフ4、スオウにソウルコア1個だけ（起導で消滅）でもソウルドラゴンSバーストがライフ3扱いで召喚される。
        // かつ、召喚されたスピリットの『召喚時』にはライフ3扱いが引き継がれず（実ライフ4のまま）2ドローは起きない。
        const s1 = game("1466-f36-ok")
        s1.players.p1.life = 4
        const suou = put(s1, "p1", SUOU, 0)
        moveSoulCore(s1.players.p1, { zone: "instance", instanceId: suou.instanceId }) // スオウはソウルコア1個だけ
        placeBurst(s1, "p1", SD_BURST)
        const handBefore = s1.players.p1.hand.length
        handleAction(s1, "p1", { type: "nextPhase" }) // attack
        handleAction(s1, "p1", { type: "attack", instanceId: suou.instanceId })
        assert(
            s1.players.p1.field.spirits.some((sp) => sp.cardId === SD_BURST),
            "実ライフ4でもスオウ起導（自身消滅）でソウルドラゴンSバーストがライフ3扱いで無償召喚される",
        )
        assert(s1.players.p1.hand.length === handBefore, "バーストで召喚されたスピリットの召喚時効果にはライフ3扱いが引き継がれない")
        assert(s1.players.p1.life === 4, "実ライフ自体は4のまま変わらない")

        // 動かない場面：カード名に「ソウルドラゴン」を含まないSバーストではライフ3扱いにならず不発
        const s2 = game("1466-f36-ng")
        s2.players.p1.life = 4
        const suou2 = put(s2, "p1", SUOU, 1)
        moveSoulCore(s2.players.p1, { zone: "instance", instanceId: suou2.instanceId })
        placeBurst(s2, "p1", NON_SD_BURST)
        handleAction(s2, "p1", { type: "nextPhase" }) // attack
        handleAction(s2, "p1", { type: "attack", instanceId: suou2.instanceId })
        assert(
            !s2.players.p1.field.spirits.some((sp) => sp.cardId === NON_SD_BURST),
            "カード名に「ソウルドラゴン」を含まないSバーストではライフ3扱いにならず召喚されない",
        )

        // 006-2 確認：自分のアタックステップのみ主君スピリットが BP+10000
        const s3 = game("1466-006-2")
        put(s3, "p1", SUOU, 3) // Lv2
        const shukun = put(s3, "p1", SD_BURST, 1) // 系統:主君, BP1000
        assert(effectiveBp(s3, "p1", shukun) === 1000, "メインステップでは上がらない")
        handleAction(s3, "p1", { type: "nextPhase" }) // attack
        assert(effectiveBp(s3, "p1", shukun) === 11000, "自分のアタックステップで主君スピリットがBP+10000")
    } finally {
        CARD_DB.delete(SD_BURST)
        CARD_DB.delete(NON_SD_BURST)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1466）")
