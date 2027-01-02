// smoke パート2444：atBattleEnd の発生源在場・Lv 維持判定（Q8479・Q8304・Q13287・Q13288・Q14090）と onBattleEnd の在場確認
import {
    act,
    assert,
    createGame,
    getCard,
    putOnField,
    type GameState,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_5 = "BS10-007" // 赤1色・コスト5以上のスピリット
const NEXUS = "BS01-100" // ルビーの太陽（ネクサス・BS16-X06 のトラッシュ配置用）
const YELLOW_SP = "BS03-063" // ポニサス（黄スピリット・BS24-103 の黄シンボル用）

const FREEDOM = "SD52-X02" // フリーダムガンダム（e4: triggered onAttack, withSelf なし, requireSelfEntryActive: true）
const DILANOS = "BS41-012" // 暴双恐龍スーパーディラノス（e3: triggered onAttack, withSelf: true, requireSelfEntryActive: true）
const CAVAL = "SJ19-04" // 転聖剣キャバルシフトオーダー（e1: brave 合体時 onAttack, requireSelfEntryActive: true）
const MARICI = "BS49-009" // 聖仙龍マ・リーチ -人態-（e2: effectGrant, requireGrantActive: true + withSelf: true）
const KAIZA = "CB12-X01" // 仮面ライダーカイザ［2］（e2: Q14090, 場離れしても対象破壊, requireSelfEntryActive: false）
const CYCLE = "BS24-103" // サイクルパワー（e2: マジック, バトル終了時回収, requireSelfEntryActive: false）
const HYDRA = "BS16-X06" // 霊峰魔龍ヤマタノヒドラ（e3: onBattleEnd 誘発, Lv2-3 でトラッシュのネクサス配置）

// コスト10のテスト用フラッシュマジック（SD52-X02 の PS装甲：コスト7以下 を貫通する）
const T_DESTROY = "ZTEST2444-DESTROY"
const T_BOUNCE = "ZTEST2444-BOUNCE"
const T_REMOVE_CORE = "ZTEST2444-REMOVE-CORE"
const T_SOZO = "ZTEST2444-SOZO" // 系統：「創造」テスト用スピリット

const TEMP_CARDS: CardData[] = [
    {
        cardId: T_DESTROY,
        name: "テスト破壊（コスト10）",
        type: "magic",
        colors: ["red"],
        cost: 10,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{
            id: `${T_DESTROY}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "destroy", count: 1 },
        }],
    },
    {
        cardId: T_BOUNCE,
        name: "テスト手札戻し（コスト10）",
        type: "magic",
        colors: ["white"],
        cost: 10,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{
            id: `${T_BOUNCE}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "return", to: "hand", count: 1 },
        }],
    },
    {
        cardId: T_REMOVE_CORE,
        name: "テストコア除去（コスト10）",
        type: "magic",
        colors: ["purple"],
        cost: 10,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{
            id: `${T_REMOVE_CORE}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "removeCores", from: ["spirit"], side: "opponent", to: "reserve", target: "one", count: 3 },
        }],
    },
    {
        cardId: T_SOZO,
        name: "テスト創造スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["創造"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

function makeAttackState(seed: string): GameState {
    const deck = { [VANILLA]: 20 }
    const s = createGame(seed, { p1: "アキラ", p2: "タクミ" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function passFlash(s: GameState) {
    act(s, s.priorityPlayer, { type: "pass" })
    act(s, s.priorityPlayer, { type: "pass" })
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(FREEDOM).name === "フリーダムガンダム", "SD52-X02 確認")
        assert(getCard(DILANOS).name === "暴双恐龍スーパーディラノス", "BS41-012 確認")
        assert(getCard(CAVAL).name === "転聖剣キャバルシフトオーダー", "SJ19-04 確認")
        assert(getCard(MARICI).name === "聖仙龍マ・リーチ -人態-", "BS49-009 確認")
        assert(getCard(KAIZA).deckName === "仮面ライダーカイザ ［2］", "CB12-X01 確認")
        assert(getCard(CYCLE).name === "サイクルパワー", "BS24-103 確認")
        assert(getCard(HYDRA).name === "霊峰魔龍ヤマタノヒドラ", "BS16-X06 確認")
        assert(getCard(RED_5).colors.length === 1 && getCard(RED_5).colors[0] === "red" && getCard(RED_5).cost >= 5, "BS10-007 は赤1色コスト5以上")
        assert(getCard(NEXUS).type === "nexus", "BS01-100 はネクサス")
        assert(getCard(YELLOW_SP).colors.includes("yellow"), "BS03-063 は黄スピリット")
    }

    for (const c of TEMP_CARDS) {
        CARD_DB.set(c.cardId, c)
    }

    console.log("=== 1. 形1: triggered onAttack（withSelf なし・requireSelfEntryActive: true）SD52-X02 ===")
    {
        // 1a: 場に残ればバトル終了時に相手ライフ1個が相手トラッシュへ
        const s = makeAttackState("p2444-1a")
        const atk = putOnField(s, "p1", FREEDOM, 2) // Lv2(コア2)
        const blk = putOnField(s, "p2", VANILLA, 1) // BP1000
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: blk.instanceId })
        passFlash(s)
        assert(s.players.p2.life === 4, `1a: 場に残ればバトル終了時に相手ライフ-1（実測:${s.players.p2.life}）`)
        assert(s.players.p2.trashCores === 1, `1a: 相手トラッシュにコア+1（実測:${s.players.p2.trashCores}）`)

        // 1b: バトル中に破壊されたら発揮しない
        const s2 = makeAttackState("p2444-1b")
        const atk2 = putOnField(s2, "p1", FREEDOM, 2)
        s2.players.p2.hand = [T_DESTROY]
        act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
        act(s2, "p2", { type: "castMagic", handIndex: 0 })
        const trashAfter2 = s2.players.p2.trashCores
        assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === atk2.instanceId), "1b: 前提 SD52-X02 はバトル中に破壊された")
        passFlash(s2)
        assert(s2.players.p2.life === 5, `1b: バトル中に破壊されたら発揮しない（実測:${s2.players.p2.life}）`)
        assert(s2.players.p2.trashCores === trashAfter2, "1b: トラッシュコアも増えない")

        // 1c: バトル中に手札に戻されたら発揮しない
        const s3 = makeAttackState("p2444-1c")
        const atk3 = putOnField(s3, "p1", FREEDOM, 2)
        s3.players.p2.hand = [T_BOUNCE]
        act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
        act(s3, "p2", { type: "castMagic", handIndex: 0 })
        const trashAfter3 = s3.players.p2.trashCores
        assert(s3.players.p1.hand.includes(FREEDOM), "1c: 前提 SD52-X02 は手札に戻った")
        passFlash(s3)
        assert(s3.players.p2.life === 5, `1c: バトル中に手札に戻されたら発揮しない（実測:${s3.players.p2.life}）`)
        assert(s3.players.p2.trashCores === trashAfter3, "1c: トラッシュコアも増えない")

        // 1d: バトル中に Lv2 → Lv1 に下がったら発揮しない
        const s4 = makeAttackState("p2444-1d")
        const atk4 = putOnField(s4, "p1", FREEDOM, 4) // コア4（Lv3）→3個除去でコア1（Lv1）
        const blk4 = putOnField(s4, "p2", VANILLA, 1)
        s4.players.p2.hand = [T_REMOVE_CORE]
        act(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
        act(s4, "p2", { type: "castMagic", handIndex: 0 })
        const trashAfter4 = s4.players.p2.trashCores
        assert(atk4.cores === 1, `1d: 前提 コアが1（Lv1）に下がった（実測:${atk4.cores}）`)
        passFlash(s4)
        act(s4, "p2", { type: "block", instanceId: blk4.instanceId })
        passFlash(s4)
        assert(s4.players.p2.life === 5, `1d: バトル中にLv1へ下がったら発揮しない（実測:${s4.players.p2.life}）`)
        assert(s4.players.p2.trashCores === trashAfter4, "1d: トラッシュコアも増えない")
    }

    console.log("=== 2. 形2: triggered onAttack（withSelf: true あり・requireSelfEntryActive: true）BS41-012 ===")
    {
        // 2a: 煌臨中 Lv2 で場に残れば、バトル終了時に煌臨元1枚につき相手ライフ1個が相手トラッシュへ
        const s = makeAttackState("p2444-2a")
        const atk = putOnField(s, "p1", DILANOS, 3) // Lv2(コア3)
        atk.kourinOrigins = [VANILLA]
        const blk = putOnField(s, "p2", VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: blk.instanceId })
        passFlash(s)
        assert(s.players.p2.life === 4, `2a: 煌臨中Lv2で場に残ればバトル終了時に相手ライフ-1（実測:${s.players.p2.life}）`)
        assert(s.players.p2.trashCores === 1, `2a: 相手トラッシュにコア+1（実測:${s.players.p2.trashCores}）`)

        // 2b: バトル中に破壊されたら発揮しない
        const s2 = makeAttackState("p2444-2b")
        const atk2 = putOnField(s2, "p1", DILANOS, 3)
        atk2.kourinOrigins = [VANILLA]
        s2.players.p2.hand = [T_DESTROY]
        act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
        act(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === atk2.instanceId), "2b: 前提 BS41-012 は破壊された")
        passFlash(s2)
        assert(s2.players.p2.life === 5, `2b: バトル中に破壊されたら発揮しない（実測:${s2.players.p2.life}）`)

        // 2c: バトル中に手札に戻されたら発揮しない
        const s3 = makeAttackState("p2444-2c")
        const atk3 = putOnField(s3, "p1", DILANOS, 3)
        atk3.kourinOrigins = [VANILLA]
        s3.players.p2.hand = [T_BOUNCE]
        act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
        act(s3, "p2", { type: "castMagic", handIndex: 0 })
        assert(s3.players.p1.hand.includes(DILANOS), "2c: 前提 BS41-012 は手札に戻った")
        passFlash(s3)
        assert(s3.players.p2.life === 5, `2c: バトル中に手札に戻されたら発揮しない（実測:${s3.players.p2.life}）`)

        // 2d: バトル中に Lv2 → Lv1 に下がったら発揮しない
        const s4 = makeAttackState("p2444-2d")
        const atk4 = putOnField(s4, "p1", DILANOS, 4) // コア4（Lv2）→コア1（Lv1）
        atk4.kourinOrigins = [VANILLA]
        const blk4 = putOnField(s4, "p2", VANILLA, 1)
        s4.players.p2.hand = [T_REMOVE_CORE]
        act(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
        act(s4, "p2", { type: "castMagic", handIndex: 0 })
        assert(atk4.cores === 1, `2d: 前提 コアが1（Lv1）に下がった（実測:${atk4.cores}）`)
        passFlash(s4)
        act(s4, "p2", { type: "block", instanceId: blk4.instanceId })
        passFlash(s4)
        assert(s4.players.p2.life === 5, `2d: バトル中にLv1へ下がったら発揮しない（実測:${s4.players.p2.life}）`)
    }

    console.log("=== 3. 形3: 合体ブレイヴの atBattleEnd（requireSelfEntryActive: true）SJ19-04 ===")
    {
        // 3a: 赤1色スピリットに合体してブロックされ場に残れば、バトル終了時に相手ライフ-1
        const s = makeAttackState("p2444-3a")
        const host = putOnField(s, "p1", RED_5, 1)
        const brave = putOnField(s, "p1", CAVAL, 0)
        attachBrave(s, "p1", host, brave)
        const blk = putOnField(s, "p2", VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: host.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: blk.instanceId })
        passFlash(s)
        assert(s.players.p2.life === 4, `3a: 合体したまま場に残ればバトル終了時に相手ライフ-1（実測:${s.players.p2.life}）`)

        // 3b: バトル中に合体スピリットが破壊されたら発揮しない
        const s2 = makeAttackState("p2444-3b")
        const host2 = putOnField(s2, "p1", RED_5, 1)
        const brave2 = putOnField(s2, "p1", CAVAL, 0)
        attachBrave(s2, "p1", host2, brave2)
        const blk2 = putOnField(s2, "p2", VANILLA, 1)
        s2.players.p2.hand = [T_DESTROY]
        act(s2, "p1", { type: "attack", instanceId: host2.instanceId })
        passFlash(s2)
        act(s2, "p2", { type: "block", instanceId: blk2.instanceId })
        act(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === host2.instanceId), "3b: 前提 合体スピリットは破壊された")
        passFlash(s2)
        assert(s2.players.p2.life === 5, `3b: バトル中に破壊されたら発揮しない（実測:${s2.players.p2.life}）`)

        // 3c: バトル中に合体スピリットが手札に戻されたら発揮しない
        const s3 = makeAttackState("p2444-3c")
        const host3 = putOnField(s3, "p1", RED_5, 1)
        const brave3 = putOnField(s3, "p1", CAVAL, 0)
        attachBrave(s3, "p1", host3, brave3)
        const blk3 = putOnField(s3, "p2", VANILLA, 1)
        s3.players.p2.hand = [T_BOUNCE]
        act(s3, "p1", { type: "attack", instanceId: host3.instanceId })
        passFlash(s3)
        act(s3, "p2", { type: "block", instanceId: blk3.instanceId })
        act(s3, "p2", { type: "castMagic", handIndex: 0 })
        assert(s3.players.p1.hand.includes(RED_5), "3c: 前提 合体スピリットは手札に戻った")
        passFlash(s3)
        assert(s3.players.p2.life === 5, `3c: バトル中に手札に戻されたら発揮しない（実測:${s3.players.p2.life}）`)
    }

    console.log("=== 4. 形4: effectGrant 経由の atBattleEnd（requireGrantActive: true + withSelf: true）BS49-009 ===")
    {
        // 4a: 付与元（Lv2）もアタッカー（創造）も場に残れば、ブロックされたバトル終了時に相手ライフ-1
        const s = makeAttackState("p2444-4a")
        putOnField(s, "p1", MARICI, 3) // Lv2(コア3)
        const atk = putOnField(s, "p1", T_SOZO, 1)
        const blk = putOnField(s, "p2", VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        passFlash(s)
        act(s, "p2", { type: "block", instanceId: blk.instanceId })
        passFlash(s)
        assert(s.players.p2.life === 4, `4a: 付与元もアタッカーも場に残ればバトル終了時に相手ライフ-1（実測:${s.players.p2.life}）`)

        // 4b: 付与元がバトル中に破壊されたら発揮しない（アタッカーは場に残る）
        const s2 = makeAttackState("p2444-4b")
        const granter2 = putOnField(s2, "p1", MARICI, 3)
        const atk2 = putOnField(s2, "p1", T_SOZO, 1)
        const blk2 = putOnField(s2, "p2", VANILLA, 1)
        s2.interactiveTargets = true
        s2.players.p2.hand = [T_DESTROY]
        act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
        act(s2, "p2", { type: "castMagic", handIndex: 0 })
        act(s2, "p2", { type: "resolveChoice", instanceId: granter2.instanceId })
        // BS49-009-e1（創造を手元に置いて残る）の任意確認が出たら断る
        if (s2.pendingChoice?.kind === "option") {
            const opts = s2.pendingChoice.options ?? []
            act(
                s2,
                s2.pendingChoice.pid,
                s2.pendingChoice.optional
                    ? { type: "resolveChoice" }
                    : { type: "resolveChoice", option: opts[opts.length - 1]! },
            )
        }
        assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === granter2.instanceId), "4b: 前提 付与元が破壊された")
        passFlash(s2)
        act(s2, "p2", { type: "block", instanceId: blk2.instanceId })
        passFlash(s2)
        assert(s2.players.p2.life === 5, `4b: 付与元が破壊されたら発揮しない（実測:${s2.players.p2.life}）`)

        // 4c: 付与元がバトル中に手札に戻されたら発揮しない
        const s3 = makeAttackState("p2444-4c")
        const granter3 = putOnField(s3, "p1", MARICI, 3)
        const atk3 = putOnField(s3, "p1", T_SOZO, 1)
        const blk3 = putOnField(s3, "p2", VANILLA, 1)
        s3.interactiveTargets = true
        s3.players.p2.hand = [T_BOUNCE]
        act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
        act(s3, "p2", { type: "castMagic", handIndex: 0 })
        act(s3, "p2", { type: "resolveChoice", instanceId: granter3.instanceId })
        if (s3.pendingChoice?.kind === "option") {
            const opts = s3.pendingChoice.options ?? []
            act(
                s3,
                s3.pendingChoice.pid,
                s3.pendingChoice.optional
                    ? { type: "resolveChoice" }
                    : { type: "resolveChoice", option: opts[opts.length - 1]! },
            )
        }
        assert(s3.players.p1.hand.includes(MARICI), "4c: 前提 付与元が手札に戻った")
        passFlash(s3)
        act(s3, "p2", { type: "block", instanceId: blk3.instanceId })
        passFlash(s3)
        assert(s3.players.p2.life === 5, `4c: 付与元が手札に戻されたら発揮しない（実測:${s3.players.p2.life}）`)

        // 4d: 付与元がバトル中に Lv1 に下がったら発揮しない
        const s4 = makeAttackState("p2444-4d")
        const granter4 = putOnField(s4, "p1", MARICI, 4) // コア4→3個除去でコア1（Lv1）
        const atk4 = putOnField(s4, "p1", T_SOZO, 1)
        const blk4 = putOnField(s4, "p2", VANILLA, 1)
        s4.interactiveTargets = true
        s4.players.p2.hand = [T_REMOVE_CORE]
        act(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
        act(s4, "p2", { type: "castMagic", handIndex: 0 })
        act(s4, "p2", { type: "resolveChoice", instanceId: granter4.instanceId })
        assert(granter4.cores === 1, `4d: 前提 付与元がコア1（Lv1）に下がった（実測:${granter4.cores}）`)
        assert(s4.players.p1.field.spirits.some((sp) => sp.instanceId === granter4.instanceId), "4d: 前提 付与元は場に残り続けている")
        passFlash(s4)
        act(s4, "p2", { type: "block", instanceId: blk4.instanceId })
        passFlash(s4)
        assert(s4.players.p2.life === 5, `4d: 付与元がLv1へ下がったら発揮しない（実測:${s4.players.p2.life}）`)

        // 4e: アタッカーがバトル中に破壊されたら（付与元が Lv2 で残っていても）発揮しない
        const s5 = makeAttackState("p2444-4e")
        putOnField(s5, "p1", MARICI, 3)
        const atk5 = putOnField(s5, "p1", T_SOZO, 1)
        const blk5 = putOnField(s5, "p2", VANILLA, 1)
        s5.interactiveTargets = true
        s5.players.p2.hand = [T_DESTROY]
        act(s5, "p1", { type: "attack", instanceId: atk5.instanceId })
        passFlash(s5)
        act(s5, "p2", { type: "block", instanceId: blk5.instanceId })
        act(s5, "p2", { type: "castMagic", handIndex: 0 })
        act(s5, "p2", { type: "resolveChoice", instanceId: atk5.instanceId })
        assert(!s5.players.p1.field.spirits.some((sp) => sp.instanceId === atk5.instanceId), "4e: 前提 アタッカーが破壊された")
        passFlash(s5)
        assert(s5.players.p2.life === 5, `4e: アタッカーが破壊されたら発揮しない（実測:${s5.players.p2.life}）`)
    }

    console.log("=== 5. 場にいなくても発揮するもの（requireSelfEntryActive: false）CB12-X01・BS24-103 ===")
    {
        // 5a: CB12-X01（Q14090）バトル中に破壊されても、指定した相手スピリットがバトル終了時に破壊される
        const s = makeAttackState("p2444-5a")
        const kaiza = putOnField(s, "p1", KAIZA, 3) // Lv2(コア3)
        const opp = putOnField(s, "p2", VANILLA, 1)
        s.players.p2.hand = [T_DESTROY]
        act(s, "p1", { type: "attack", instanceId: kaiza.instanceId })
        act(s, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === kaiza.instanceId), "5a: 前提 カイザはバトル中に破壊された")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "5a: 前提 バトル終了前は相手スピリットがいる")
        passFlash(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "5a: カイザが破壊されてもバトル終了時に相手スピリットが破壊される（Q14090）")

        // 5b: CB12-X01（Q14090）バトル中に手札に戻されても対象破壊が発揮する
        const s2 = makeAttackState("p2444-5b")
        const kaiza2 = putOnField(s2, "p1", KAIZA, 3)
        const opp2 = putOnField(s2, "p2", VANILLA, 1)
        s2.players.p2.hand = [T_BOUNCE]
        act(s2, "p1", { type: "attack", instanceId: kaiza2.instanceId })
        act(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(s2.players.p1.hand.includes(KAIZA), "5b: 前提 カイザは手札に戻った")
        passFlash(s2)
        assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "5b: カイザが手札に戻ってもバトル終了時に相手スピリットが破壊される（Q14090）")

        // 5c: BS24-103（マジック）使用後トラッシュにある状態から、バトル終了時に手札に戻る
        const s3 = makeAttackState("p2444-5c")
        const atk3 = putOnField(s3, "p1", YELLOW_SP, 1)
        s3.players.p1.hand = [CYCLE]
        act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
        act(s3, "p2", { type: "pass" })
        act(s3, "p1", { type: "castMagic", handIndex: 0 })
        assert(s3.players.p1.trashCards.includes(CYCLE), "5c: 前提 サイクルパワーはトラッシュにある")
        passFlash(s3)
        act(s3, "p2", { type: "takeLife" })
        assert(s3.players.p1.hand.includes(CYCLE), "5c: マジックの atBattleEnd はバトル終了時に手札に戻る")
    }

    console.log("=== 6. onBattleEnd の誘発で書いたカード（BS16-X06 霊峰魔龍ヤマタノヒドラ） ===")
    {
        // 6a: Lv2 で場に残ればバトル終了時にトラッシュのネクサスを配置する
        const s = makeAttackState("p2444-6a")
        const hydra = putOnField(s, "p1", HYDRA, 4) // Lv2(コア4)
        s.players.p1.trashCards = [NEXUS]
        act(s, "p1", { type: "attack", instanceId: hydra.instanceId })
        passFlash(s)
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === NEXUS), "6a: Lv2で場に残れば onBattleEnd でトラッシュのネクサスが配置される")

        // 6b: バトル中に破壊されたら onBattleEnd は発揮しない
        const s2 = makeAttackState("p2444-6b")
        const hydra2 = putOnField(s2, "p1", HYDRA, 4)
        s2.players.p1.trashCards = [NEXUS]
        s2.players.p2.hand = [T_DESTROY]
        act(s2, "p1", { type: "attack", instanceId: hydra2.instanceId })
        act(s2, "p2", { type: "castMagic", handIndex: 0 })
        assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === hydra2.instanceId), "6b: 前提 ヤマタノヒドラは破壊された")
        passFlash(s2)
        assert(s2.players.p1.field.nexuses.length === 0, "6b: 破壊されたら onBattleEnd は発揮しない")

        // 6c: バトル中に手札に戻されたら onBattleEnd は発揮しない
        const s3 = makeAttackState("p2444-6c")
        const hydra3 = putOnField(s3, "p1", HYDRA, 4)
        s3.players.p1.trashCards = [NEXUS]
        s3.players.p2.hand = [T_BOUNCE]
        act(s3, "p1", { type: "attack", instanceId: hydra3.instanceId })
        act(s3, "p2", { type: "castMagic", handIndex: 0 })
        assert(s3.players.p1.hand.includes(HYDRA), "6c: 前提 ヤマタノヒドラは手札に戻った")
        passFlash(s3)
        assert(s3.players.p1.field.nexuses.length === 0, "6c: 手札に戻されたら onBattleEnd は発揮しない")

        // 6d: バトル中に Lv1 に下がったら onBattleEnd は発揮しない
        const s4 = makeAttackState("p2444-6d")
        const hydra4 = putOnField(s4, "p1", HYDRA, 4) // コア4（Lv2）→3個除去でコア1（Lv1）
        s4.players.p1.trashCards = [NEXUS]
        s4.players.p2.hand = [T_REMOVE_CORE]
        act(s4, "p1", { type: "attack", instanceId: hydra4.instanceId })
        act(s4, "p2", { type: "castMagic", handIndex: 0 })
        assert(hydra4.cores === 1, `6d: 前提 ヤマタノヒドラがコア1（Lv1）に下がった（実測:${hydra4.cores}）`)
        passFlash(s4)
        act(s4, "p2", { type: "takeLife" })
        assert(s4.players.p1.field.nexuses.length === 0, "6d: Lv1へ下がったら onBattleEnd は発揮しない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2444）")
} finally {
    for (const c of TEMP_CARDS) {
        CARD_DB.delete(c.cardId)
    }
}
