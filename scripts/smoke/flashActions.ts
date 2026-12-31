// part2313・part2323 が共用する「フラッシュで使う操作」の場面の表
import {
    assert,
    createGame,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameAction, GameState } from "./helpers"

export const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
export const AWAKEN = "BS01-013" // タウロスナイト（【覚醒】）
export const DRAW = "BS01-117" // ダブルドロー（フラッシュあり）
export const ACTIVATED = "BS08-030" // 機人フィアラル（起動フラッシュ）
export const ACCEL = "BS37-004" // スピノスレッガー（フラッシュ【アクセル】）
export const CHANGE = "CB04-003" // 仮面ライダークウガ マイティフォーム（フラッシュ【チェンジ】）
export const KOURIN = "BS40-008" // 煌速龍マッハドラゴン（フラッシュ《煌臨》）
export const SOKU = "BS02-026" // マッハジー（【神速】）
export const RESSHIN = "BS16-X03" // 烈の覇王セイリュービ（【烈神速】）
export const MUMEI = "BSC20-006" // 妖術師ムメイ（トラッシュからのフラッシュ召喚）
export const SWAP_SUMMON = "BS07-022" // ブラックカラカロッサム（入れ替え召喚）
export const KARAKA = "BS06-026" // カラカロッサム
export const SHU = "BS35-XX02" // 天魔王ゴッド・ゼクス -終ノ型-（入れ替え）
export const GO = "BS35-041" // 天魔王ゴッド・ゼクス -伍ノ型-
export const BURST_GRANT = "BS17-043" // 神獣セグー
export const KOBO = "BS03-054" // アルカナドール・トリア（【光芒】）
export const BURST_MAGIC = "BS14-091" // 双光気弾

export function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].reserve = 30
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].deck = Array.from({ length: 40 }, () => VAN)
        s.players[pid].hand = []
    }
    return s
}

// p1 がアタックし、p2 が優先権を渡して p1 のフラッシュにする
export function attackToFlash(s: GameState, attacker: CardInstance): void {
    if (s.phase === "main") assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "p1 の優先権")
}

export function endBattle(s: GameState): void {
    while (s.isFlashTiming && !s.pendingChoice) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "パス")
    if (s.battle) assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.battle === null, "バトル終了")
}

// 返り値は「そのとき送る操作」。場面は1バトル目にも2バトル目にも使えるように組む
export type Scenario = (s: GameState) => { attacker?: CardInstance; action: () => GameAction }

export function withMumei(s: GameState): void {
    s.players.p1.trashCards = [MUMEI]
}

// フラッシュで使う GameAction はすべてここに場面を書く。null＝フラッシュ効果を使う操作ではない
export const FLASH_ACTIONS: Record<GameAction["type"], Record<string, Scenario> | null> = {
    castMagic: { マジック: (s) => { s.players.p1.hand = [DRAW]; return { action: () => ({ type: "castMagic", handIndex: 0, timing: "flash" }) } } },
    rebirthFlash: null,
    useHandAbility: {
        アクセル: (s) => { s.players.p1.hand = [ACCEL]; return { action: () => ({ type: "useHandAbility", handIndex: 0, effectId: `${ACCEL}-e1` }) } },
        チェンジ: (s) => {
            s.players.p1.hand = [CHANGE]
            const a = putOnField(s, "p1", CHANGE, 3)
            return { attacker: a, action: () => ({ type: "useHandAbility", handIndex: 0, effectId: `${CHANGE}-e1` }) }
        },
    },
    useHandBurstEffect: {
        手札のバースト効果: (s) => {
            s.players.p1.hand = [BURST_MAGIC]
            putOnField(s, "p1", BURST_GRANT, 3)
            const a = putOnField(s, "p1", KOBO, 3)
            return { attacker: a, action: () => ({ type: "useHandBurstEffect", handIndex: 0 }) }
        },
    },
    handSwapWithField: {
        入れ替え: (s) => {
            s.players.p1.hand = [SHU]
            const a = putOnField(s, "p1", GO, 5)
            return { attacker: a, action: () => ({ type: "handSwapWithField", handIndex: 0, effectId: `${SHU}-e1`, targetInstanceId: a.instanceId }) }
        },
    },
    kourin: {
        煌臨: (s) => {
            s.players.p1.hand = [KOURIN]
            const a = putOnField(s, "p1", "BS01-X01", 3)
            return { attacker: a, action: () => ({ type: "kourin", handIndex: 0, targetInstanceId: a.instanceId }) }
        },
    },
    summon: {
        神速: (s) => { s.players.p1.hand = [SOKU]; return { action: () => ({ type: "summon", handIndex: 0, mode: { kind: "soku" } }) } },
        烈神速: (s) => { s.players.p1.hand = [RESSHIN]; s.players.p1.trashCores = 10; return { action: () => ({ type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) } },
    },
    activateAbility: {
        起動能力: (s) => {
            const a = putOnField(s, "p1", ACTIVATED, 1)
            return { action: () => ({ type: "activateAbility", instanceId: a.instanceId, effectId: `${ACTIVATED}-e2` }) }
        },
    },
    awaken: {
        覚醒: (s) => {
            const a = putOnField(s, "p1", AWAKEN, 1)
            const from = putOnField(s, "p1", VAN, 3)
            return { action: () => ({ type: "awaken", instanceId: a.instanceId, fromInstanceId: from.instanceId, count: 1 }) }
        },
    },
    summonFromTrash: {
        トラッシュからの召喚: (s) => {
            withMumei(s)
            return { action: () => ({ type: "summonFromTrash", trashIndex: s.players.p1.trashCards.indexOf(MUMEI), paySoulCoreFromReserve: true }) }
        },
    },
    resolveChoice: null, // 使うと決めた効果への回答。使う前の入口で止める
    setBurst: null,
    activateSetBurst: null, // 『相手のアタックステップ』なので、この表の場面（p1 のアタック中）では使えない。下で個別に見る
    setNexus: null,
    setOracleMode: null,
    setPayToNegate: null,
    swapSoulCore: null,
    moveCore: null,
    combineBrave: null,
    detachBrave: null,
    exchangeBrave: null,
    swapImajinSlot: null,
    attack: null,
    block: null,
    takeLife: null,
    pass: null,
    nextPhase: null,
    endTurn: null,
    surrender: null,
}
