// smoke パート2426（BS52 転醒X「世界」3種＋CP「パスト/フューチャー」3種＋BS52-X01・部品 F52B-13・F52B-14・symbolAddGrant.max）
// 対象：BS52-TCP01 / BS52-TCP01_B / BS52-TCP02 / BS52-TCP02_B / BS52-TCP03 / BS52-TCP03_B /
//       BS52-TX01 / BS52-TX01_B / BS52-TX02 / BS52-TX02_B / BS52-TX03 / BS52-TX03_B / BS52-X01
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame as rawCreateGame,
    createInstance,
    getCard,
    giveTimed,
    placeBurst,
    putOnField,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { addCount, countOf } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { destroySpirit } from "../../server/src/logic/removal"
import { instanceSymbolColors } from "../../shared/rules/symbols"
import { effectiveBp } from "../../shared/rules/bp"
import { cardNameIs } from "../../shared/rules/targetFilter"
import { matchesPick } from "../../shared/rules/cardPick"
import { refreshSpirit } from "../../server/src/logic/state/exhaust"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { fireTrigger } from "../../server/src/logic/triggers"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_BIG = "BS01-017" // ランスラプトル（赤・コスト5・BP3000）
const PURPLE_SPIRIT = "BS01-030" // 紫スピリット
const GREEN_SPIRIT = "BS01-053" // 緑スピリット
const WHITE_SPIRIT = "BS01-076" // 白スピリット（レイ・ブレット）
const YELLOW_SPIRIT = "BS01-082" // 黄スピリット
const RED_MAGIC = "BS01-121" // 赤マジック（フラッシュ効果あり）
const BLUE_KIGEN = "BS52-052" // 異海巨人カーティス（青1色・起幻・コスト4・BP3000/5000）
const GW_ZEUS = "BS46-X09" // 創界神ゼウス（赤・非起幻）
const GW_APHRODITE = "BS48-X10" // 創界神アプロディーテ（黄・非起幻）
const SUMMON_DESTROY_BURST = "BS14-010" // 召喚時BP4000以下2体破壊＋【バースト：相手の『このスピリット/ブレイヴの召喚時』発揮後】
const BRAVE_CARD = "BS10-061" // 赤ブレイヴ（合体分離確認用）

function createGame(): GameState {
    const s = rawCreateGame("bs52-t4", { p1: "P1", p2: "P2" }, { p1: { [RED_VANILLA]: 10 }, p2: { [RED_VANILLA]: 10 } })
    s.turn = 2
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function placeGrandwalker(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    return putOnField(state, pid, cardId, cores)
}

function moveSoulCoreTo(state: GameState, pid: PlayerId, loc: GameState["players"][PlayerId]["soulCore"]): void {
    state.players[pid].soulCore = loc
}

function crushOppLife(state: GameState, actorPid: PlayerId): void {
    resolveAction(state, actorPid, null, { type: "lifeCrush", count: 1, dest: "reserve" })
}

// ============================================================
// 1. BS52-TCP01 / BS52-TCP01_B（ディオニュソス・パスト / フューチャー）Q8275〜Q8279
// ============================================================
function testTcp01(): void {
    // 1a. カード名扱い（場・手札・トラッシュ）＋召喚時2枚ドロー
    {
        const s = createGame()
        s.phase = "main"
        s.players.p1.reserve = 10
        s.players.p1.hand = ["BS52-TCP01"]
        s.players.p1.deck = [PURPLE_SPIRIT, PURPLE_SPIRIT, PURPLE_SPIRIT, PURPLE_SPIRIT]
        assert(
            matchesPick("BS52-TCP01", { name: "創界神ディオニュソス" }, undefined, undefined, s, "p1", "hand"),
            "TCP01: 手札/ゾーンでもカード名「創界神ディオニュソス」として扱う",
        )
        const handBefore = s.players.p1.hand.length
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        const sp = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-TCP01")
        assert(sp !== undefined, "TCP01: 召喚できた")
        assert(cardNameIs(sp!, "創界神ディオニュソス"), "TCP01: 場でも創界神ディオニュソスとして扱う")
        assert(s.players.p1.hand.length === handBefore - 1 + 2, `TCP01: 召喚時2ドロー（実際=${s.players.p1.hand.length}）`)
        checkNoBackFaceOffField(s)
    }

    // 1b. 転醒（相手ライフ減少）でコア＋ソウルコアがコア保護を無視してすべてリザーブへ（Q8277）＋ブレイヴ分離
    //     ＋裏返り時の《神託》（紫スピリットのみ対象・Q8279）＋転醒時（相手創界神2つから1個ずつ計2個ボイド→同数2個を自身へ・Q8278）
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        const sp = putOnField(s, "p1", "BS52-TCP01", 2)
        // ソウルコアを自身に載せる
        moveSoulCoreTo(s, "p1", { zone: "instance", instanceId: sp.instanceId })
        // 効果耐性を付与（Q8277：置かれているコアすべてはリザーブに置かれるのは効果耐性でも防げない）
        giveTimed(s, sp, { type: "immune" }, "turn", "p1")
        // ブレイヴを合体させておく（裏が創界神ネクサスなので分離される）
        const br = createInstance(BRAVE_CARD, s.turn, 0)
        attachBrave(s, "p1", sp, br)

        // デッキ上3枚：紫スピリット2枚＋赤マジック1枚（紫スピリットのみ神託対象・Q8279）
        s.players.p1.deck = [PURPLE_SPIRIT, RED_MAGIC, PURPLE_SPIRIT, RED_VANILLA]
        // 相手の創界神ネクサス2つにコア1個ずつ（Q8278：それぞれから1個ずつ計2個ボイドに置ける）
        const oppGw1 = placeGrandwalker(s, "p2", GW_ZEUS, 1)
        const oppGw2 = placeGrandwalker(s, "p2", GW_APHRODITE, 1)
        const resBefore = s.players.p1.reserve

        crushOppLife(s, "p1")

        const gw = s.players.p1.field.grandwalkers.find((x) => x.cardId === "BS52-TCP01_B")
        assert(gw !== undefined, "TCP01: 相手ライフ減少で BS52-TCP01_B へ転醒した")
        assert(s.players.p1.field.spirits.every((x) => x.instanceId !== sp.instanceId), "TCP01: 転醒後はスピリット欄にいない")
        // 通常コア2個がリザーブへ移り、そのうち1個が分離ブレイヴの維持に使われる（計 resBefore + 1）
        assert(s.players.p1.reserve === resBefore + 1, `TCP01(Q8277): コア保護があっても通常コア2個がリザーブへ（分離ブレイヴ1個差し引き=${s.players.p1.reserve}）`)
        assert(s.players.p1.soulCore?.zone === "reserve", "TCP01(Q8277): ソウルコアもリザーブへ移動")
        assert((gw!.braveRefs?.length ?? 0) === 0, "TCP01: 合体ブレイヴが分離された")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_CARD && x.cores === 1), "TCP01: 分離ブレイヴが場に1コアで残る")
        assert(countOf(s, "p1") === 1, "TCP01_B: カウント+1")
        assert(oppGw1.cores === 0 && oppGw2.cores === 0, `TCP01_B(Q8278): 相手創界神2つから1個ずつ計2個ボイドへ（${oppGw1.cores}, ${oppGw2.cores}）`)
        // 神託2個（紫スピリット2枚）＋転醒時2個＝合計4個
        assert(gw!.cores === 4, `TCP01_B(Q8278/Q8279): 神託2＋転醒時2＝4コア（実際=${gw!.cores}）`)
    }

    // 1c. カウント6以上では転醒できない
    {
        const s = createGame()
        s.phase = "attack"
        addCount(s, "p1", 6)
        const sp = putOnField(s, "p1", "BS52-TCP01", 1)
        crushOppLife(s, "p1")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "TCP01: カウント6では転醒しない")
        assert(s.players.p1.field.grandwalkers.length === 0, "TCP01: カウント6で創界神にならない")
    }

    // 1d. 相手によってフィールドを離れるときに転醒して残る
    {
        const s = createGame()
        s.phase = "main"
        const sp = putOnField(s, "p1", "BS52-TCP01", 1)
        destroySpirit(s, "p1", sp.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
        assert(s.players.p1.field.grandwalkers.some((x) => x.cardId === "BS52-TCP01_B"), "TCP01: 相手破壊で転醒して場に残る")
    }

    // 1e. 【神技：3】Lv2フラッシュ（お互いのアタックステップ・ターン1回）：相手の疲労スピリット1体破壊
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p2"
        const gw = placeGrandwalker(s, "p1", "BS52-TCP01_B", 6)
        const rested = putOnField(s, "p2", RED_VANILLA, 1)
        const refreshed = putOnField(s, "p2", RED_BIG, 1)
        // p2 がアタック→疲労＆p1にフラッシュ優先権
        act(s, "p2", { type: "attack", instanceId: rested.instanceId })

        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS52-TCP01_B-e2" })
        assert(gw.cores === 3, `TCP01_B 神技3: コア3個ボイド（残=${gw.cores}）`)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === rested.instanceId), "TCP01_B 神技3: 疲労スピリットを破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === refreshed.instanceId), "TCP01_B 神技3: 回復スピリットは残る")

        // ターン2回目は不可（対象が残っていてもターン1回制限で拒否される）
        refreshed.isRested = true
        act(s, "p2", { type: "pass" })
        const res2 = act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS52-TCP01_B-e2" })
        assert(res2 !== null && res2.includes("すでに"), `TCP01_B 神技3: ターン2回目は使えない（err=${res2}）`)
    }
    console.log("  [OK] BS52-TCP01 / BS52-TCP01_B")
}

// ============================================================
// 2. BS52-TCP02 / BS52-TCP02_B（ヘルメス・パスト / フューチャー）Q8280〜Q8284
// ============================================================
function testTcp02(): void {
    // 2a. 召喚時：自身と他の自分の転醒スピリット1体にボイドからコア1個ずつ（非転醒には置かない）
    {
        const s = createGame()
        s.phase = "main"
        s.players.p1.reserve = 10
        s.players.p1.hand = ["BS52-TCP02"]
        const otherRebirth = putOnField(s, "p1", "BS52-TCP01", 1)
        const nonRebirth = putOnField(s, "p1", GREEN_SPIRIT, 1)
        assert(matchesPick("BS52-TCP02", { name: "創界神ヘルメス" }, undefined, undefined, s, "p1", "hand"), "TCP02: 創界神ヘルメス扱い")

        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        const selfSp = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-TCP02")!
        assert(selfSp.cores === 2, `TCP02: 自身に+1コア（${selfSp.cores}）`)
        assert(otherRebirth.cores === 2, `TCP02: 他の転醒スピリットに+1コア（${otherRebirth.cores}）`)
        assert(nonRebirth.cores === 1, `TCP02: 非転醒スピリットには置かれない（${nonRebirth.cores}）`)
    }

    // 2b. 転醒はLv2のみ（Lv1では不可、Lv2なら可）＋転醒時の2モード選択（デッキ下戻し / コア+2）
    {
        const s = createGame()
        s.phase = "attack"
        const lv1 = putOnField(s, "p1", "BS52-TCP02", 1) // Lv1(1)
        crushOppLife(s, "p1")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === lv1.instanceId), "TCP02: Lv1では転醒しない")

        // Lv2(3コア)＋対話でモード2（ボイドからコア2個を自身に置く）を選ぶ
        s.interactiveTargets = true
        lv1.cores = 3
        s.players.p1.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 緑スピリット無し→神託0個
        const oppRested = putOnField(s, "p2", RED_VANILLA, 1)
        oppRested.isRested = true
        crushOppLife(s, "p1")
        // 転醒確認に「はい」
        assert(s.pendingChoice !== null, "TCP02: 転醒確認が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        // 神託と転醒時の順序選択が出る場合は転醒時を先に進める／神託確認をスキップ
        while (s.pendingChoice !== null) {
            const p = s.pendingChoice
            if (p.kind === "option") {
                const opts = p.options ?? []
                const opt = opts.find((o) => o.includes("コア2個") || o.includes("転醒時") || o.includes("置かない") || o.includes("いいえ")) ?? opts[0]!
                act(s, p.pid, { type: "resolveChoice", option: opt })
            } else {
                act(s, p.pid, { type: "resolveChoice" })
            }
        }
        const gw = s.players.p1.field.grandwalkers.find((x) => x.cardId === "BS52-TCP02_B")
        assert(gw !== undefined, "TCP02: Lv2で転醒成功")
        assert(gw!.cores === 2, `TCP02_B: モード2でコア2個置かれた（実際=${gw!.cores}）`)
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "TCP02_B: モード2では相手スピリットは戻らない")
    }

    // 2c. 転醒時モード1（疲労状態の相手スピリット1体をデッキの下に戻す）
    {
        const s = createGame()
        s.phase = "attack"
        const lv2 = putOnField(s, "p1", "BS52-TCP02", 3)
        s.players.p1.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]
        const oppRested = putOnField(s, "p2", RED_VANILLA, 1)
        oppRested.isRested = true
        crushOppLife(s, "p1")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "TCP02_B: モード1で疲労スピリットをデッキ下へ")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === RED_VANILLA, "TCP02_B: デッキの下に戻った")
        assert(lv2.cardId === "BS52-TCP02_B", "TCP02_B: 裏面になっている")
    }

    // 2d. 【神技：1】Lv2フラッシュ（自分のアタックステップ・ターン1回）：起幻/剣獣の緑スピリット1体を回復
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        const gw = placeGrandwalker(s, "p1", "BS52-TCP02_B", 2)
        const target = putOnField(s, "p1", "BS52-TCP02", 1) // 緑・起幻/剣獣
        act(s, "p1", { type: "attack", instanceId: target.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS52-TCP02_B-e2" })
        assert(gw.cores === 1, "TCP02_B 神技1: コア1個ボイド")
        assert(!target.isRested, "TCP02_B 神技1: 緑・起幻スピリットが回復した")
    }
    console.log("  [OK] BS52-TCP02 / BS52-TCP02_B")
}

// ============================================================
// 3. BS52-TCP03 / BS52-TCP03_B（アプロディーテ・パスト / フューチャー）Q8285〜Q8289
// ============================================================
function testTcp03(): void {
    // 3a. 召喚時：ライフ5以下で+1、ライフ6では増えない
    {
        const s = createGame()
        s.phase = "main"
        s.players.p1.reserve = 10
        s.players.p1.life = 5
        s.players.p1.hand = ["BS52-TCP03", "BS52-TCP03"]
        assert(matchesPick("BS52-TCP03", { name: "創界神アプロディーテ" }, undefined, undefined, s, "p1", "hand"), "TCP03: 創界神アプロディーテ扱い")
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.life === 6, `TCP03: ライフ5→6（実際=${s.players.p1.life}）`)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.life === 6, `TCP03: ライフ6のときは増えない（実際=${s.players.p1.life}）`)
    }

    // 3b. 転醒はLv3のみ（Lv2不可・Lv3可）＋転醒時：アプロディーテ創界神2つに分けて計2個（Q8288）
    {
        const s = createGame()
        s.phase = "attack"
        const sp = putOnField(s, "p1", "BS52-TCP03", 2) // Lv2(2)
        crushOppLife(s, "p1")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "TCP03: Lv2では転醒しない")

        sp.cores = 3 // Lv3(3)
        s.players.p1.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA] // 黄スピリット無し→神託0
        const otherAphro = placeGrandwalker(s, "p1", GW_APHRODITE, 0)
        crushOppLife(s, "p1")
        const selfGw = s.players.p1.field.grandwalkers.find((x) => x.cardId === "BS52-TCP03_B")
        assert(selfGw !== undefined, "TCP03: Lv3で転醒成功")
        assert(selfGw!.cores + otherAphro.cores === 2, `TCP03_B(Q8288): アプロディーテ創界神へ合計2コア配置（${selfGw!.cores} + ${otherAphro.cores}）`)
    }

    // 3c. 【神技：2】Lv2フラッシュ（相手のアタックステップ・ゲーム中1回同名）：手札のマジック1枚を無償使用
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p2"
        const gw1 = placeGrandwalker(s, "p1", "BS52-TCP03_B", 4)
        const gw2 = placeGrandwalker(s, "p1", "BS52-TCP03_B", 4)
        s.players.p1.reserve = 0
        s.players.p1.hand = [RED_MAGIC, RED_MAGIC]
        const oppSp = putOnField(s, "p2", RED_VANILLA, 1) // BP1000（BS01-121 で焼かれる対象）
        const oppSp2 = putOnField(s, "p2", RED_VANILLA, 1)
        act(s, "p2", { type: "attack", instanceId: oppSp.instanceId })

        act(s, "p1", { type: "activateAbility", instanceId: gw1.instanceId, effectId: "BS52-TCP03_B-e2" })
        assert(gw1.cores === 2, `TCP03_B 神技2: コア2個ボイド（残=${gw1.cores}）`)
        assert(s.players.p1.hand.length === 1, "TCP03_B 神技2: 手札のマジック1枚を無償使用した")
        assert(s.players.p2.field.spirits.length === 1, "TCP03_B 神技2: マジック効果が発揮された")

        // 同名の2つ目でもゲーム中2回目は不可
        if (!s.battle) act(s, "p2", { type: "attack", instanceId: oppSp2.instanceId })
        else {
            act(s, "p2", { type: "pass" })
        }
        const res2 = act(s, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BS52-TCP03_B-e2" })
        assert(res2 !== null, "TCP03_B 神技2: ゲーム中2回目は同名2つ目でも使えない")
    }
    console.log("  [OK] BS52-TCP03 / BS52-TCP03_B")
}

// ============================================================
// 4. BS52-TX01 / BS52-TX01_B（赤の世界 / 赤き神龍皇）Q23091〜Q23095
// ============================================================
function testTx01(): void {
    // 4a. 配置時：最もBPの低い相手スピリット1体を破壊（Q23093）
    {
        const s = createGame()
        s.phase = "main"
        s.players.p1.reserve = 10
        s.players.p1.hand = ["BS52-TX01"]
        const low = putOnField(s, "p2", RED_VANILLA, 1) // BP1000
        const high = putOnField(s, "p2", RED_BIG, 1) // BP3000
        act(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "TX01(Q23093): 最もBPの低い相手を破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === high.instanceId), "TX01(Q23093): 高い方は残る")
    }

    // 4b. 本来のコスト5以上の赤1色スピリットのバトル終了時：相手ライフ1個リザーブへ（重複しない）
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        s.players.p2.life = 5
        putOnField(s, "p1", "BS52-TX01", 0)
        putOnField(s, "p1", "BS52-TX01", 0) // 2枚並べて重複しないことを確認
        // 転醒しないようにカウント6にしておく
        addCount(s, "p1", 6)
        const attacker = putOnField(s, "p1", RED_BIG, 1) // 赤1色・本来のコスト5
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        // アタックのライフダメージ1＋赤の世界バトル終了時1（2枚あっても重複せず1）＝計2点減って残り3
        assert(s.players.p2.life === 3, `TX01: バトル終了時ライフ1個（重複なし、残ライフ=${s.players.p2.life}）`)
    }

    // 4c. コスト5以上の赤スピリットのアタックでソウルコアを置いて転醒→転醒時（カウント2未満10000以下 / カウント2以上20000以下）
    //     ＋【根幻回帰】（Q23095）＋赤シンボル+1（重複しない）
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        addCount(s, "p1", 1) // 転醒でカウント2になる → BP20000以下破壊
        const nx = putOnField(s, "p1", "BS52-TX01", 0)
        moveSoulCoreTo(s, "p1", { zone: "reserve" })
        const attacker = putOnField(s, "p1", RED_BIG, 1) // 赤・コスト5
        const bigOpp = putOnField(s, "p2", "BS52-X01", 3) // Lv2 BP12000（カウント1なら焼けないがカウント2で焼ける）

        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        const txB = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-TX01_B")
        assert(txB !== undefined, "TX01: コスト5以上の赤スピリットのアタックで転醒した")
        assert(
            s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === txB!.instanceId,
            "TX01: ソウルコアが赤き神龍皇に置かれた",
        )
        assert(countOf(s, "p1") === 2, "TX01_B: カウント2になった")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === bigOpp.instanceId), "TX01_B: カウント2でBP12000を破壊")

        // 本来のコスト5以上の赤スピリットに赤シンボル+1（重複しない）
        const symWithOne = instanceSymbolColors(attacker).filter((c) => c === "red").length
        assert(symWithOne === 2, `TX01_B: 赤シンボル+1（実際=${symWithOne}）`)
        putOnField(s, "p1", "BS52-TX01_B", 1)
        const symWithTwo = instanceSymbolColors(attacker).filter((c) => c === "red").length
        assert(symWithTwo === 2, `TX01_B: 赤シンボル+1は重複しない（実際=${symWithTwo}）`)

        // 【根幻回帰】（Q23095）：相手効果で破壊されるとき裏返して BS52-TX01 を配置（カウントは増えない＋配置時が発揮）
        s.players.p1.reserve = 10
        const oppTarget = putOnField(s, "p2", RED_VANILLA, 1)
        const countBefore = countOf(s, "p1")
        destroySpirit(s, "p1", txB!.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
        assert(s.players.p1.field.nexuses.some((x) => x.cardId === "BS52-TX01"), "TX01_B(Q23095): 根幻回帰で赤の世界として配置")
        assert(countOf(s, "p1") === countBefore, "TX01_B(Q23095): 根幻回帰ではカウントは増えない")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "TX01_B(Q23095): 根幻回帰後の配置時が発揮")
    }
    console.log("  [OK] BS52-TX01 / BS52-TX01_B")
}

// ============================================================
// 5. BS52-TX02 / BS52-TX02_B（白の世界 / 白き機神）Q23096〜Q23101
// ============================================================
function testTx02(): void {
    // 5a. 配置時：シンボル2つ以上の相手スピリットをデッキ下へ（シンボル1は不可）
    {
        const s = createGame()
        s.phase = "main"
        s.players.p1.reserve = 10
        s.players.p1.hand = ["BS52-TX02"]
        const sym1 = putOnField(s, "p2", RED_VANILLA, 1)
        const sym2 = putOnField(s, "p2", RED_BIG, 1)
        giveTimed(s, sym2, { type: "symbolAdd", color: "red", count: 1 }, "turn", "p2") // シンボル2つにする
        act(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sym2.instanceId), "TX02: シンボル2以上の相手をデッキ下へ")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === sym1.instanceId), "TX02: シンボル1の相手は残る")
    }

    // 5b. 自分のライフが減ったとき：相手スピリット1体を手札に戻せる
    {
        const s = createGame()
        s.phase = "main"
        putOnField(s, "p1", "BS52-TX02", 0)
        const opp = putOnField(s, "p2", RED_VANILLA, 1)
        crushOppLife(s, "p2")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "TX02: 自分のライフ減少で相手を手札に戻す")
        assert(s.players.p2.hand.includes(RED_VANILLA), "TX02: 相手の手札に戻った")
    }

    // 5c. 白スピリットの効果回復で転醒→転醒時（トラッシュ白1色スピリット3枚以上で相手手札2枚ランダム破棄・ターン1回同名）
    //     ＋アタック時耐性貫通バウンス（Q23101）＋【根幻回帰】（Q23100）
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        const nx1 = putOnField(s, "p1", "BS52-TX02", 0)
        moveSoulCoreTo(s, "p1", { zone: "reserve" })
        const whiteSp = putOnField(s, "p1", WHITE_SPIRIT, 1)
        whiteSp.isRested = true
        s.players.p1.trashCards = [WHITE_SPIRIT, WHITE_SPIRIT, WHITE_SPIRIT]
        s.players.p2.hand = [RED_VANILLA, PURPLE_SPIRIT, GREEN_SPIRIT]

        refreshSpirit(s, "p1", whiteSp, "magic")
        const tx2B = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-TX02_B")
        assert(tx2B !== undefined, "TX02: 白スピリットの効果回復で転醒した")
        assert(s.players.p2.hand.length === 1, `TX02_B(Q23099): トラッシュ白1色スピリット3枚以上で相手手札2枚破棄（残=${s.players.p2.hand.length}）`)

        // アタック時：相手の効果では防げない（【超装甲：白】の耐性を貫通・Q23101）
        const armoredOpp = putOnField(s, "p2", RED_BIG, 1)
        giveTimed(s, armoredOpp, { type: "keyword", keyword: "superArmor", colors: ["white"] }, "turn", "p2")
        act(s, "p1", { type: "attack", instanceId: tx2B!.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === armoredOpp.instanceId), "TX02_B(Q23101): 耐性貫通で相手を手札に戻す")
        assert(s.players.p2.hand.includes(RED_BIG), "TX02_B(Q23101): 相手の手札に戻った")

        // 【根幻回帰】（Q23100・Q1369：別のカードとして新しい instanceId で配置）
        s.players.p1.reserve = 10
        destroySpirit(s, "p1", tx2B!.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
        assert(s.players.p1.field.nexuses.some((x) => x.cardId === "BS52-TX02" && x.instanceId !== nx1.instanceId), "TX02_B(Q23100): 根幻回帰で白の世界に戻る")
    }
    console.log("  [OK] BS52-TX02 / BS52-TX02_B")
}

// ============================================================
// 6. BS52-TX03 / BS52-TX03_B（青の世界 / 青き異神）Q23102〜Q23108・F52B-13
// ============================================================
function testTx03(): void {
    // 6a. 配置時：相手の創界神ネクサスすべてのコアすべてをボイドに置く
    {
        const s = createGame()
        s.phase = "main"
        s.players.p1.reserve = 10
        s.players.p1.hand = ["BS52-TX03"]
        const g1 = placeGrandwalker(s, "p2", GW_ZEUS, 4)
        const g2 = placeGrandwalker(s, "p2", GW_APHRODITE, 3)
        act(s, "p1", { type: "setNexus", handIndex: 0, cores: 0 })
        assert(g1.cores === 0 && g2.cores === 0, `TX03: 相手創界神すべてのコアすべてをボイドへ（${g1.cores}, ${g2.cores}）`)
    }

    // 6b. F52B-13（Q23105・Q23107）：対話モードで相手召喚時（BS14-010）の対象確定後に BS52-TX03 の無効化確認が出る
    //     →青1色起幻スピリット（BS52-052）を疲労させて無効化すると破壊されず、相手の召喚時発揮後バーストも発動できない
    {
        const s = createGame()
        s.interactiveTargets = true
        s.phase = "main"
        s.turnPlayer = "p2"
        s.players.p2.reserve = 10
        s.players.p2.hand = [SUMMON_DESTROY_BURST]
        putOnField(s, "p1", "BS52-TX03", 0)
        const blueKigen = putOnField(s, "p1", BLUE_KIGEN, 1) // BP3000（BS14-010 の対象にもなる）
        const otherTarget = putOnField(s, "p1", RED_VANILLA, 1) // BP1000
        const extraTarget = putOnField(s, "p1", GREEN_SPIRIT, 1) // BP1000（候補3体にして対象選択を発生させる）
        // p1（青の世界の持ち主）に召喚時発揮後バーストをセット（無効化したら発動できない・Q23107）
        placeBurst(s, "p1", SUMMON_DESTROY_BURST)

        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        // まず p2 が破壊対象2体を選ぶ（Q23105：対象確認が先）
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "TX03(Q23105): 先に相手スピリットの対象選択が出る")
        act(s, "p2", { type: "resolveChoice", instanceId: otherTarget.instanceId })
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "TX03(Q23105): 2体目の対象選択")
        act(s, "p2", { type: "resolveChoice", instanceId: extraTarget.instanceId })

        // 対象確定直後・解決前に p1 へ BS52-TX03 の無効化確認が出る
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, "TX03(Q23105): 対象確認後に無効化確認が出る")
        assert(s.pendingChoice!.candidates?.includes(blueKigen.instanceId) === true, "TX03: 起幻・青1色スピリットが疲労コスト候補")
        act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })

        assert(blueKigen.isRested, "TX03: コストの起幻・青1色スピリットが疲労した")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === otherTarget.instanceId), "TX03: 無効化したので破壊されなかった")
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === extraTarget.instanceId), "TX03: 2体目も破壊されなかった")
        // 無効化されたので召喚時発揮後バーストは発動確認が出ない（Q23107）
        assert(s.pendingChoice === null, `TX03(Q23107): 無効化時は召喚時発揮後バーストが発動できない（pending=${s.pendingChoice?.kind}）`)
        assert(s.players.p1.burst !== null, "TX03(Q23107): バーストは伏せられたまま")
    }

    // 6c. F52B-13（Q23105）：「無効にしない」を選べばそのまま召喚時効果が解決される
    {
        const s = createGame()
        s.interactiveTargets = true
        s.phase = "main"
        s.turnPlayer = "p2"
        s.players.p2.reserve = 10
        s.players.p2.hand = [SUMMON_DESTROY_BURST]
        putOnField(s, "p1", "BS52-TX03", 0)
        const blueKigen = putOnField(s, "p1", BLUE_KIGEN, 1)
        const victim = putOnField(s, "p1", RED_VANILLA, 1)

        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        // 候補2体（2体破壊）なので自動確定→すぐ p1 へ無効化確認
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, "TX03: 無効化確認が出る")
        act(s, "p1", { type: "resolveChoice" })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === victim.instanceId), "TX03: 無効にしないを選んだので破壊された")
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === blueKigen.instanceId), "TX03: 2体目も破壊された")
    }

    // 6d. F52B-13（Q23106）：相手スピリットが青装甲/耐性を持つときは無効にできない
    {
        const s = createGame()
        s.phase = "main"
        s.turnPlayer = "p2"
        putOnField(s, "p1", "BS52-TX03", 0)
        const victim = putOnField(s, "p1", "BS52-X01", 1) // Lv1 BP7000（AI自動選択で blueKigen BP3000 より優先破壊される）
        const blueKigen = putOnField(s, "p1", BLUE_KIGEN, 1)
        // 転醒時効果（BS52-TX01_B）に【超装甲：青】を付与して無効化不可を確認（Q23106）
        const oppTxB = putOnField(s, "p2", "BS52-TX01_B", 1)
        giveTimed(s, oppTxB, { type: "keyword", keyword: "superArmor", colors: ["blue"] }, "turn", "p2")
        // 転醒時トリガーを直接発火
        fireTrigger(s, "p2", oppTxB, "onFlip")
        assert(!blueKigen.isRested, "TX03(Q23106): 青装甲の相手スピリットの転醒時は無効化できない")
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === victim.instanceId), "TX03(Q23106): 相手の転醒時効果はそのまま解決")
    }

    // 6e. 転醒（ライフ減少）→転醒時（非起幻の相手創界神1つ破壊）＋自分のアタックステップ中「起幻・青」はBP比べで破壊されない＋【根幻回帰】
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        const nx = putOnField(s, "p1", "BS52-TX03", 0)
        moveSoulCoreTo(s, "p1", { zone: "reserve" })
        const oppGwNonKigen = placeGrandwalker(s, "p2", GW_ZEUS, 2) // 非起幻
        const oppGwKigen = placeGrandwalker(s, "p2", "BS52-TCP01_B", 2) // 起幻あり（破壊不可）

        // 相手スピリットがいないので chooseActionMode は創界神破壊モードを自動選択
        crushOppLife(s, "p1")
        const tx3B = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-TX03_B")
        assert(tx3B !== undefined, "TX03: ライフ減少で青き異神へ転醒した")
        assert(!s.players.p2.field.grandwalkers.some((x) => x.instanceId === oppGwNonKigen.instanceId), "TX03_B: 起幻を持たない相手創界神を破壊")
        assert(s.players.p2.field.grandwalkers.some((x) => x.instanceId === oppGwKigen.instanceId), "TX03_B: 起幻を持つ相手創界神は破壊されない")

        // 自分のアタックステップ：起幻・青スピリットはBP比べで破壊されない
        const blocker = putOnField(s, "p2", "BS52-X01", 5) // Lv3 BP22000（tx3B は BP6000）
        act(s, "p1", { type: "attack", instanceId: tx3B!.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "block", instanceId: blocker.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === tx3B!.instanceId), "TX03_B: 起幻・青スピリットはBP比べで破壊されない")

        // 【根幻回帰】（Q23108・Q1369：別のカードとして新しい instanceId で配置）
        s.players.p1.reserve = 10
        destroySpirit(s, "p1", tx3B!.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
        assert(s.players.p1.field.nexuses.some((x) => x.cardId === "BS52-TX03" && x.instanceId !== nx.instanceId), "TX03_B(Q23108): 根幻回帰で青の世界に戻る")
    }
    console.log("  [OK] BS52-TX03 / BS52-TX03_B")
}

// ============================================================
// 7. BS52-X01（醒龍皇リバーサルドラゴン）Q8261・F52B-14・symbolAddGrant.max
// ============================================================
function testX01(): void {
    // 7a. アタック時：BP以下破壊＋赤1色トラッシュ3枚以上＆カウント4でライフ2個ボイド＋ゲーム中1回制限（破壊は2回目も可・Q8261）
    //     ＋Lv2・Lv3アタック時：カウント1につき赤シンボル+1（最大3個）
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        s.players.p2.life = 5
        addCount(s, "p1", 4) // カウント4 → ライフ2個ボイド、シンボル+3（上限3）
        s.players.p1.trashCards = [RED_VANILLA, RED_BIG, RED_MAGIC] // 赤1色カード3枚
        const x1 = putOnField(s, "p1", "BS52-X01", 3) // Lv2 BP12000
        const x2 = putOnField(s, "p1", "BS52-X01", 3) // 同名2体目
        const opp1 = putOnField(s, "p2", RED_BIG, 1) // BP3000（破壊対象1）
        const opp2 = putOnField(s, "p2", RED_VANILLA, 1) // BP1000（破壊対象2）

        // 1回目のアタック：BP以下破壊＋ライフ2個ボイド＋シンボル1+3=4
        act(s, "p1", { type: "attack", instanceId: x1.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "X01: アタック時BP以下破壊（1回目）")
        assert(s.players.p2.life === 3, `X01(F52B-14): カウント4でライフ2個ボイド（残ライフ=${s.players.p2.life}）`)
        const symsAt4 = instanceSymbolColors(x1).filter((c) => c === "red").length
        assert(symsAt4 === 4, `X01(symbolAddGrant.max): カウント4で赤シンボル1+上限3=4（実際=${symsAt4}）`)

        // バトル終了まで進める（ダメージは4点で0になるのを避けるためライフを戻してから）
        s.players.p2.life = 10
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 6, `X01: 4シンボルで4ダメージ（残=${s.players.p2.life}）`)

        // 2回目のアタック（同名2体目）：ライフ減少はゲーム中1回のため不発、前半のBP以下破壊は使える（Q8261）
        act(s, "p1", { type: "attack", instanceId: x2.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "X01(Q8261): 2回目もBP以下破壊は使える")
        assert(s.players.p2.life === 6, `X01(Q8261/F52B-14): ライフ減少はゲーム中2回目は使えない（残=${s.players.p2.life}）`)
    }

    // 7b. ライフ減少の上限4個（カウント10→4個まで）＋Lv1ではシンボルが増えない
    {
        const s = createGame()
        s.phase = "attack"
        s.turnPlayer = "p1"
        s.players.p2.life = 6
        addCount(s, "p1", 10)
        s.players.p1.trashCards = [RED_VANILLA, RED_BIG, RED_MAGIC]
        const x1 = putOnField(s, "p1", "BS52-X01", 1) // Lv1
        act(s, "p1", { type: "attack", instanceId: x1.instanceId })
        assert(s.players.p2.life === 2, `X01: カウント10でもライフ減少は最大4個（残=${s.players.p2.life}）`)
        const symsLv1 = instanceSymbolColors(x1).filter((c) => c === "red").length
        assert(symsLv1 === 1, `X01: Lv1ではシンボルが増えない（実際=${symsLv1}）`)
    }
    console.log("  [OK] BS52-X01")
}

// ============================================================
// 8. F52B-13（BS52-TX03）対象確認後の無効化：全アクション種別の横断検証
//    コア除去（1体／2体配分）・BPマイナス・重疲労・「〜か、〜」・2段（その後）・トラッシュ回収・対象なし・召喚/アタック時のアタック
// ============================================================
function testTx03AllActions(): void {
    const setupNegateBoard = () => {
        const s = createGame()
        s.interactiveTargets = true
        s.phase = "main"
        s.turnPlayer = "p2"
        s.players.p2.reserve = 20
        putOnField(s, "p1", "BS52-TX03", 0)
        const blueKigen = putOnField(s, "p1", BLUE_KIGEN, 3)
        return { s, blueKigen }
    }

    // 8a. コアを取る（1体）：BSC24-022（召喚時：相手のスピリット1体のコア2個を相手のリザーブに置く）
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 3)
        const t2 = putOnField(s, "p1", WHITE_SPIRIT, 3)
        s.players.p2.hand = ["BSC24-022"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        // 対象を選ぶ前には聞かれない
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-removeCores(1体/neg=${doNegate}): 先にp2の対象選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        // 選んだ後に、対象の名前つきで聞かれる
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-removeCores(1体/neg=${doNegate}): 対象選択後に無効化確認`)
        assert(s.pendingChoice!.prompt.includes(getCard(RED_BIG).name), `TX03-removeCores(1体/neg=${doNegate}): 対象名が含まれる（${s.pendingChoice!.prompt}）`)
        assert(t1.cores === 3 && t2.cores === 3, `TX03-removeCores(1体/neg=${doNegate}): 確認前はまだコアが動いていない`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(t1.cores === 3 && blueKigen.isRested, "TX03-removeCores(1体): 無効化でコアは減らない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(t1.cores === 1 && !blueKigen.isRested, `TX03-removeCores(1体): 見送りでコア2個減少（残=${t1.cores}）`)
        }
    }

    // 8b. コアを分けて取る（2体）：BSC24-012（召喚時：相手のスピリットのコア3個を相手のリザーブに置く）
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 3)
        const t2 = putOnField(s, "p1", WHITE_SPIRIT, 3)
        s.players.p2.hand = ["BSC24-012"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        // 3個を t1 に2個、t2 に1個配分する間、無効化確認は出ず盤面のコアも動かない
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-spread(neg=${doNegate}): 1個目はp2選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined && t1.cores === 3, `TX03-spread(neg=${doNegate}): 2個目もp2選択・コア不変`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined && t1.cores === 3, `TX03-spread(neg=${doNegate}): 3個目もp2選択・コア不変`)
        act(s, "p2", { type: "resolveChoice", instanceId: t2.instanceId })
        // 配分確定後に「〜からコア2個、〜からコア1個」の文言つきで聞かれる
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-spread(neg=${doNegate}): 配分確定後に無効化確認`)
        const expectPart = `${getCard(RED_BIG).name}からコア2個、${getCard(WHITE_SPIRIT).name}からコア1個`
        assert(s.pendingChoice!.prompt.includes(expectPart), `TX03-spread(neg=${doNegate}): 配分内訳が出る（${s.pendingChoice!.prompt}）`)
        assert(t1.cores === 3 && t2.cores === 3, `TX03-spread(neg=${doNegate}): 確認前はまだコアが動いていない`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(t1.cores === 3 && t2.cores === 3 && blueKigen.isRested, "TX03-spread: 無効化で何も起きない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(t1.cores === 1 && t2.cores === 2 && !blueKigen.isRested, `TX03-spread: 見送りで2個と1個が取れる（${t1.cores}, ${t2.cores}）`)
        }
    }

    // 8c. BPを下げる：BS19-049（召喚時：このターンの間、相手のスピリット1体をBP-2000する）
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 1) // BP3000
        s.players.p2.hand = ["BS19-049"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-bpMinus(neg=${doNegate}): 先にp2の対象選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-bpMinus(neg=${doNegate}): 対象選択後に無効化確認`)
        assert(s.pendingChoice!.prompt.includes(getCard(RED_BIG).name), `TX03-bpMinus(neg=${doNegate}): 対象名が含まれる（${s.pendingChoice!.prompt}）`)
        const bpBefore = effectiveBp(s, "p1", t1)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(effectiveBp(s, "p1", t1) === bpBefore && blueKigen.isRested, "TX03-bpMinus: 無効化でBPは下がらない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(effectiveBp(s, "p1", t1) === bpBefore - 2000, `TX03-bpMinus: 見送りでBP-2000（${effectiveBp(s, "p1", t1)}）`)
        }
    }

    // 8d. 重疲労：BS44-031（【旋風：1】召喚時：相手のスピリット/アルティメット1体を重疲労させる）
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 1)
        s.players.p2.hand = ["BS44-031"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-heavyExhaust(neg=${doNegate}): 先にp2の対象選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-heavyExhaust(neg=${doNegate}): 対象選択後に無効化確認`)
        assert(s.pendingChoice!.prompt.includes(getCard(RED_BIG).name), `TX03-heavyExhaust(neg=${doNegate}): 対象名が含まれる（${s.pendingChoice!.prompt}）`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(!t1.heavyRested && !t1.isRested && blueKigen.isRested, "TX03-heavyExhaust: 無効化で重疲労しない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(t1.heavyRested === true && t1.isRested === true, "TX03-heavyExhaust: 見送りで重疲労する")
        }
    }

    // 8e. 「〜か、〜」の選択：BS44-035（召喚時：相手創界神1つのコアすべてをリザーブ、または相手スピリット4体を重疲労）
    //     モード選択 → その中の創界神対象選択 → 両方見てから無効化確認
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const gw1 = placeGrandwalker(s, "p1", GW_ZEUS, 3)
        placeGrandwalker(s, "p1", GW_APHRODITE, 2)
        s.players.p2.hand = ["BS44-035"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        // 1) まずモード選択（無効化確認はまだ出ない）
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "option" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-chooseMode(neg=${doNegate}): 先にモード選択`)
        const gwMode = s.pendingChoice!.options!.find((o) => o.includes("創界神"))!
        act(s, "p2", { type: "resolveChoice", option: gwMode })
        // 2) 次に創界神の対象選択（無効化確認はまだ出ない）
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "target" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-chooseMode(neg=${doNegate}): モード選択後に創界神の対象選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: gw1.instanceId })
        // 3) 対象確定後に創界神名つきで無効化確認が出る
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-chooseMode(neg=${doNegate}): 対象確定後に無効化確認`)
        assert(s.pendingChoice!.prompt.includes(getCard(GW_ZEUS).name), `TX03-chooseMode(neg=${doNegate}): 創界神名が含まれる（${s.pendingChoice!.prompt}）`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(gw1.cores === 3 && blueKigen.isRested, "TX03-chooseMode: 無効化で創界神コアは減らない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(gw1.cores === 0 && !blueKigen.isRested, `TX03-chooseMode: 見送りで創界神コアが0（実際=${gw1.cores}）`)
        }
    }

    // 8f. 「Aする。その後、Bする」の2段：BS48-X05（召喚時：1体をBP-8000する。その後、BP0の1体を破壊できる）
    //     1段目の対象選択後に1回だけ聞き、無効なら2段目も解決せず、見送りなら2段目で再度聞かれない
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 1) // BP2000 → BP-8000でBP0
        const bpBefore = effectiveBp(s, "p1", t1)
        s.players.p2.hand = ["BS48-X05"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-seq(neg=${doNegate}): 先に1段目のBP-対象選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-seq(neg=${doNegate}): 1段目対象選択後に無効化確認`)
        assert(s.pendingChoice!.prompt.includes(getCard(RED_BIG).name), `TX03-seq(neg=${doNegate}): 対象名が含まれる（${s.pendingChoice!.prompt}）`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(s.pendingChoice === null, "TX03-seq: 無効化で2段目も起きない")
            assert(s.players.p1.field.spirits.some((x) => x.instanceId === t1.instanceId) && effectiveBp(s, "p1", t1) === bpBefore, "TX03-seq: 無効化でBPも破壊も起きない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            // 2段目（BP0破壊）は確認が1回（p2の任意破壊）出ても、BS52-TX03 の無効化確認は二度と出ない
            while (s.pendingChoice !== null) {
                assert(s.pendingChoice.spiritTriggerNegate === undefined, "TX03-seq: 2段目で無効化確認は再度出ない")
                const p = s.pendingChoice
                if (p.kind === "option" && p.options?.[0] !== undefined) act(s, p.pid, { type: "resolveChoice", option: p.options[0] })
                else if (p.candidates[0] !== undefined) act(s, p.pid, { type: "resolveChoice", instanceId: p.candidates[0] })
                else act(s, p.pid, { type: "resolveChoice" })
            }
            assert(!s.players.p1.field.spirits.some((x) => x.instanceId === t1.instanceId), "TX03-seq: 見送りで1段目・2段目とも解決して破壊された")
        }
    }

    // 8g. トラッシュから手札に戻す：BS01-014（召喚時：自分のトラッシュにあるスピリットカード1枚を手札に戻す）
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        s.players.p2.trashCards = [RED_BIG, WHITE_SPIRIT]
        s.players.p2.hand = ["BS01-014"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "card" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-moveCards(neg=${doNegate}): 先にトラッシュのカード選択`)
        act(s, "p2", { type: "resolveChoice", cardIndex: 1 }) // WHITE_SPIRIT を選択
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-moveCards(neg=${doNegate}): カード選択後に無効化確認`)
        assert(s.pendingChoice!.prompt.includes(getCard(WHITE_SPIRIT).name), `TX03-moveCards(neg=${doNegate}): 選んだカード名が含まれる（${s.pendingChoice!.prompt}）`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(!s.players.p2.hand!.includes(WHITE_SPIRIT) && s.players.p2.trashCards.includes(WHITE_SPIRIT), "TX03-moveCards: 無効化で手札に戻らない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(s.players.p2.hand!.includes(WHITE_SPIRIT) && !s.players.p2.trashCards.includes(WHITE_SPIRIT), "TX03-moveCards: 見送りで手札に戻る")
        }
    }

    // 8h. 対象がいないときは聞かれない（トラッシュ空の BS01-014）
    {
        const { s, blueKigen } = setupNegateBoard()
        s.players.p2.trashCards = []
        s.players.p2.hand = ["BS01-014"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.pendingChoice === null && !blueKigen.isRested, "TX03-noTarget: 対象0件の効果では無効化を聞かれない")
    }

    // 8i. 『召喚/アタック時』をアタックで発揮した時は聞かれない：BS44-043（召喚/アタック時：相手スピリット1体を手札に戻す）
    {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 1)
        const attacker = putOnField(s, "p2", "BS44-043", 1)
        s.phase = "attack"
        act(s, "p2", { type: "attack", instanceId: attacker.instanceId })
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, "TX03-onAttack: アタック時で対象選択")
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        // BS52-TX03 の無効化確認は出ず、そのまま手札に戻る
        assert(s.pendingChoice === null || s.pendingChoice.spiritTriggerNegate === undefined, "TX03-onAttack: 召喚/アタック時のアタック発揮では無効化を聞かれない")
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === t1.instanceId) && !blueKigen.isRested, "TX03-onAttack: アタック時効果がそのまま解決")
    }

    // 8j. 「無効にしない」を選んだ直後に structuredClone(state) した状態で続きを解決しても、もう一度聞かれない
    {
        const { s } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 1) // BP2000 → BP-8000でBP0
        s.players.p2.hand = ["BS48-X05"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, "TX03-clone: 1段目後に無効化確認")
        // 「無効にしない」を選んだ直後に structuredClone
        act(s, "p1", { type: "resolveChoice" })
        assert(s.pendingChoice !== null && s.pendingChoice.spiritTriggerNegate === undefined, "TX03-clone: 見送り後に2段目の選択待ちに入る")
        const cloned = structuredClone(s)
        while (cloned.pendingChoice !== null) {
            assert(cloned.pendingChoice.spiritTriggerNegate === undefined, "TX03-clone: clone後の2段目で無効化確認が再出しない")
            const p = cloned.pendingChoice
            if (p.kind === "option" && p.options?.[0] !== undefined) act(cloned, p.pid, { type: "resolveChoice", option: p.options[0] })
            else if (p.candidates[0] !== undefined) act(cloned, p.pid, { type: "resolveChoice", instanceId: p.candidates[0] })
            else act(cloned, p.pid, { type: "resolveChoice" })
        }
        assert(!cloned.players.p1.field.spirits.some((x) => x.instanceId === t1.instanceId), "TX03-clone: clone後も2段目まで解決して破壊された")
        assert(cloned.spiritTriggerNegateByToken === undefined, "TX03-clone: 効果解決後は GameState の応答記録が消える")
    }

    // 8k. 2体を重疲労させる『召喚時』：SJ18-04（【旋風：2】召喚時：相手のスピリット/アルティメット2体を重疲労させる）
    //     2体とも選んだ後に、2体の名前つきで聞かれる
    for (const doNegate of [true, false]) {
        const { s, blueKigen } = setupNegateBoard()
        const t1 = putOnField(s, "p1", RED_BIG, 1)
        const t2 = putOnField(s, "p1", WHITE_SPIRIT, 1)
        s.players.p2.hand = ["SJ18-04"]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
        // 1体目の選択前：無効化確認は出ない
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-heavy2(neg=${doNegate}): 1体目はp2選択`)
        act(s, "p2", { type: "resolveChoice", instanceId: t1.instanceId })
        // 1体目選択後・2体目選択前：まだ重疲労せず、無効化確認も出ない
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.spiritTriggerNegate === undefined, `TX03-heavy2(neg=${doNegate}): 2体目もp2選択`)
        assert(!t1.heavyRested && !t1.isRested, `TX03-heavy2(neg=${doNegate}): 2体目を選ぶ前はまだ1体目も重疲労していない`)
        act(s, "p2", { type: "resolveChoice", instanceId: t2.instanceId })
        // 2体とも選んだ後：2体の名前つきで無効化確認が出る
        assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.spiritTriggerNegate !== undefined, `TX03-heavy2(neg=${doNegate}): 2体確定後に無効化確認`)
        const prompt = s.pendingChoice!.prompt
        assert(prompt.includes(getCard(RED_BIG).name) && prompt.includes(getCard(WHITE_SPIRIT).name), `TX03-heavy2(neg=${doNegate}): 2体の名前が含まれる（${prompt}）`)
        assert(!t1.heavyRested && !t2.heavyRested, `TX03-heavy2(neg=${doNegate}): 確認前はまだどちらも重疲労していない`)
        if (doNegate) {
            act(s, "p1", { type: "resolveChoice", instanceId: blueKigen.instanceId })
            assert(!t1.heavyRested && !t2.heavyRested && blueKigen.isRested, "TX03-heavy2: 無効化で2体とも重疲労しない")
        } else {
            act(s, "p1", { type: "resolveChoice" })
            assert(t1.heavyRested === true && t2.heavyRested === true && !blueKigen.isRested, "TX03-heavy2: 見送りで2体とも重疲労する")
        }
        assert(s.spiritTriggerNegateByToken === undefined, `TX03-heavy2(neg=${doNegate}): 解決後は応答記録が消える`)
    }

    console.log("  [OK] F52B-13 横断検証（11場面）")
}

// ============================================================
// 実行
// ============================================================
console.log("=== smoke part2426: BS52 世界3種・パスト/フューチャー3種・BS52-X01 ===")
testTcp01()
testTcp02()
testTcp03()
testTx01()
testTx02()
testTx03()
testX01()
testTx03AllActions()
console.log("=== part2426 すべて通過 ===")
