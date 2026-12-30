// smoke パート2124（BS48 u03：黄8枚の効果・条件・非発火・対話再開の確認）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasFamily,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { cardHasFamily } from "../../shared/rules/keywordState"
import type { CardData } from "../../server/src/type"

const SEFER = "BS48-047" // セフェル（黄・スピリット・コスト2・想獣）
const SHIROTSUME = "BS48-050" // 神華の妖精シロツメ（黄・スピリット・コスト4・楽族）
const BELLADONNA = "BS48-051" // 神華の妖精ベラドンナ（黄・スピリット・コスト4・天渡/楽族）
const AKEKU = "BS48-052" // 幻翼獣アケク（黄・スピリット・コスト4・想獣）
const SEGU = "BS48-057" // 太陽獣セグ（黄・スピリット・コスト8・界渡/想獣）
const SOPDIEL = "BS48-070" // エジットの天使長ソプディエル（黄・アルティメット・コスト6・界渡/天霊）
const TEMPLE = "BS48-087" // アプロディーテの神華神殿（黄・ネクサス・コスト3・天渡付与）
const ECHIDNA = "BS48-RV005" // 幻獣神姫エキドゥナ（黄・スピリット・コスト6・天渡/楽族/想獣）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000/3000）
const RED4 = "BS01-014" // リューマン（赤・スピリット・コスト4）
const CELL_MEDAL = "CB08-077" // セルメダル（黄・マジック・コスト3・フラッシュで自分のフィールドに置く）
const NORMAL_MAGIC = "BS09-081" // サマーソルトターン（黄・マジック・コスト7・系統なし）
const ULT_FREIA = "BS24-070" // アルティメット・フレイア（白・アルティメット・コスト6・Lv3:10000/Lv4:15000/Lv5:21000）
const IBIS_BIRD = "BS47-091" // 聖刻鳥鎧イビスバード（ブレイヴ・合体条件：コスト4以上のスピリット/アルティメット）

const GAKUZOKU_MAGIC = "ZTEST2124-GAKUZOKU-MAGIC"

const gakuzokuMagicCard: CardData = {
    cardId: GAKUZOKU_MAGIC,
    name: "テスト楽族マジック",
    type: "magic",
    colors: ["yellow"],
    cost: 3,
    reduction: [],
    family: ["楽族"],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：このターンの間、自分のスピリット1体をBP+1000する。",
    effects: [
        {
            id: `${GAKUZOKU_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: {
                type: "timedEffect",
                duration: "turn",
                side: "own",
                count: 1,
                content: [{ type: "bp", amount: 1000 }],
            },
        },
    ],
}

CARD_DB.set(GAKUZOKU_MAGIC, gakuzokuMagicCard)

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(SEFER).name === "セフェル" && getCard(SEFER).cost === 2, "BS48-047")
        assert(getCard(SHIROTSUME).name === "神華の妖精シロツメ" && getCard(SHIROTSUME).cost === 4, "BS48-050")
        assert(getCard(BELLADONNA).name === "神華の妖精ベラドンナ" && getCard(BELLADONNA).cost === 4, "BS48-051")
        assert(getCard(AKEKU).name === "幻翼獣アケク" && getCard(AKEKU).cost === 4, "BS48-052")
        assert(getCard(SEGU).name === "太陽獣セグ" && getCard(SEGU).cost === 8, "BS48-057")
        assert(getCard(SOPDIEL).name === "エジットの天使長ソプディエル" && getCard(SOPDIEL).type === "ultimate", "BS48-070")
        assert(getCard(TEMPLE).name === "アプロディーテの神華神殿" && getCard(TEMPLE).type === "nexus", "BS48-087")
        assert(getCard(ECHIDNA).name === "幻獣神姫エキドゥナ" && getCard(ECHIDNA).cost === 6, "BS48-RV005")
        assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
        assert(getCard(CELL_MEDAL).name === "セルメダル" && getCard(CELL_MEDAL).type === "magic", "CELL_MEDAL")
        assert(getCard(ULT_FREIA).name === "アルティメット・フレイア" && getCard(ULT_FREIA).type === "ultimate", "ULT_FREIA")
        assert(getCard(IBIS_BIRD).name === "聖刻鳥鎧イビスバード" && getCard(IBIS_BIRD).type === "brave", "IBIS_BIRD")
    }

    function game(seed: string, interactive = false): GameState {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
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
        s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
        const inst = createInstance(cardId, s.turn, cores)
        s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
        refreshLevelAsOverrides(s)
        return inst
    }

    function toAttack(s: GameState, pid: PlayerId = "p1"): void {
        s.turnPlayer = pid
        s.phase = "main"
        handleAction(s, pid, { type: "nextPhase" })
        assert((s.phase as string) === "attack", "アタックステップへ遷移")
    }

    function tryBlock(s: GameState, atkId: string, blkId: string): boolean {
        s.battle = null
        const atk = [...s.players.p1.field.spirits, ...s.players.p1.field.ultimates].find((i) => i.instanceId === atkId)!
        atk.isRested = false
        handleAction(s, "p1", { type: "attack", instanceId: atkId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        const res = handleAction(s, "p2", { type: "block", instanceId: blkId })
        return res === null
    }

    console.log("=== 1. BS48-047 セフェル：通常召喚（想獣オープン／非想獣）と効果召喚（オープン拒否でもドロー） ===")
    {
        // 1a. 通常召喚・デッキトップが想獣 → 手札に加える、追加ドローなし
        const s = game("047-a")
        s.players.p1.hand = [SEFER]
        s.players.p1.deck = [AKEKU, VANILLA, VANILLA]
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.includes(AKEKU) && s.players.p1.hand.length === 1, "047-1a: 想獣を手札に加え、通常召喚なので追加ドローなし")

        // 1b. 通常召喚・デッキトップが非想獣 → 手札に加わらずデッキに戻る
        const s2 = game("047-b")
        s2.players.p1.hand = [SEFER]
        s2.players.p1.deck = [VANILLA, RED4, RED4]
        handleAction(s2, "p1", { type: "summon", handIndex: 0 })
        assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck.length === 3, "047-1b: 非想獣は手札に加わらずデッキへ戻る")

        // 1c. 効果召喚（アケク経由・対話あり）でオープンを断っても「その後」の1ドローは実行される
        const s3 = game("047-c", true)
        putSpirit(s3, "p1", AKEKU, 1)
        const victim = putSpirit(s3, "p1", SHIROTSUME, 1)
        s3.players.p1.hand = [SEFER]
        s3.players.p1.deck = [RED4, VANILLA, VANILLA]
        destroySpirit(s3, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(s3.pendingChoice?.kind === "option", "047-1c: アケクの発動確認")
        handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! })
        assert(s3.pendingChoice?.kind === "card", "047-1c: 手札から召喚する想獣の選択")
        handleAction(s3, "p1", { type: "resolveChoice", cardIndex: 0 })
        if (s3.pendingChoice?.kind === "option" && s3.pendingChoice.options?.[0]?.includes("コア")) {
            handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice.options[0]! })
        }
        assert(s3.pendingChoice?.kind === "option", "047-1c: セフェルのオープン確認")
        // オープンを断る（2番目の選択肢）
        handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! })
        assert(s3.players.p1.hand.length === 1 && s3.players.p1.hand[0] === RED4, "047-1c: オープンを断っても効果召喚なら1ドローする")
    }

    console.log("=== 2. BS48-050 神華の妖精シロツメ：フィールドマジック枚数BP+とLv2アタック時BP0バウンス ===")
    {
        // 2a. 常時BP+1000（フィールドマジック2枚 → 楽族+2000、非楽族は+0）
        const s = game("050-a")
        const shiro = putSpirit(s, "p1", SHIROTSUME, 1) // Lv1 BP3000
        const bella = putSpirit(s, "p1", BELLADONNA, 1) // Lv1 BP4000
        const nonGaku = putSpirit(s, "p1", VANILLA, 1) // Lv1 BP1000
        assert(effectiveBp(s, "p1", shiro) === 3000, "050-1: フィールドマジック0枚ならBP3000")
        s.players.p1.field.magics.push(createInstance(CELL_MEDAL, s.turn, 0), createInstance(CELL_MEDAL, s.turn, 0))
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", shiro) === 5000, "050-1: フィールドマジック2枚でシロツメ+2000")
        assert(effectiveBp(s, "p1", bella) === 6000, "050-1: フィールドマジック2枚でベラドンナ+2000")
        assert(effectiveBp(s, "p1", nonGaku) === 1000, "050-1: 楽族以外はBP+されない")

        // 2b. Lv2アタック時：BP0の相手アルティメットをデッキ下へ
        const s2 = game("050-b")
        const shiro2 = putSpirit(s2, "p1", SHIROTSUME, 2) // Lv2
        const oppUlt = putSpirit(s2, "p2", ULT_FREIA, 1) // Lv3 BP10000
        s2.timedEffects.push({
            ownerPid: "p1",
            sourceCardId: BELLADONNA,
            until: "turn",
            target: { kind: "instance", instanceId: oppUlt.instanceId },
            content: [{ type: "bp", amount: -10000 }],
        })
        refreshLevelAsOverrides(s2)
        assert(effectiveBp(s2, "p2", oppUlt) === 0, "050-2: 相手アルティメットがBP0")
        toAttack(s2, "p1")
        handleAction(s2, "p1", { type: "attack", instanceId: shiro2.instanceId })
        assert(s2.players.p2.field.ultimates.length === 0 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === ULT_FREIA, "050-2: BP0の相手アルティメットがデッキ下に戻る")

        // 2c. Lv1アタック時・BP>0相手のみ → 戻らない
        const s3 = game("050-c")
        const shiroLv1 = putSpirit(s3, "p1", SHIROTSUME, 1) // Lv1
        const oppSp = putSpirit(s3, "p2", VANILLA, 1)
        s3.timedEffects.push({
            ownerPid: "p1",
            sourceCardId: BELLADONNA,
            until: "turn",
            target: { kind: "instance", instanceId: oppSp.instanceId },
            content: [{ type: "bp", amount: -5000 }],
        })
        toAttack(s3, "p1")
        handleAction(s3, "p1", { type: "attack", instanceId: shiroLv1.instanceId })
        assert(s3.players.p2.field.spirits.length === 1, "050-2: Lv1では戻らない")

        const s4 = game("050-d")
        const shiroLv2 = putSpirit(s4, "p1", SHIROTSUME, 2)
        putSpirit(s4, "p2", VANILLA, 1) // BP1000
        toAttack(s4, "p1")
        handleAction(s4, "p1", { type: "attack", instanceId: shiroLv2.instanceId })
        assert(s4.players.p2.field.spirits.length === 1, "050-2: BP>0の相手は戻らない")
    }

    console.log("=== 3. BS48-051 神華の妖精ベラドンナ：召喚時BP-5000破壊+フィールドマジック回収とアタックステップライフ+1 ===")
    {
        // 3a. 召喚時：BP5000以下2体を破壊 → フィールドマジック1枚を手札に戻す（対話あり）
        const s = game("051-a", true)
        s.players.p1.hand = [BELLADONNA]
        s.players.p1.field.magics.push(createInstance(CELL_MEDAL, s.turn, 0))
        putSpirit(s, "p2", VANILLA, 1) // BP1000
        putSpirit(s, "p2", SEFER, 1) // BP2000
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        let choiceSteps = 0
        for (let guard = 0; guard < 10 && s.pendingChoice; guard++) {
            choiceSteps++
            const pc = s.pendingChoice
            const actor = pc.actorPid ?? "p1"
            const err = pc.kind === "option" && pc.options?.[0] !== undefined
                ? handleAction(s, actor, { type: "resolveChoice", option: pc.options[0] })
                : pc.kind === "target" && pc.candidates[0] !== undefined
                    ? handleAction(s, actor, { type: "resolveChoice", instanceId: pc.candidates[0] })
                    : pc.kind === "card"
                        ? handleAction(s, actor, { type: "resolveChoice", cardIndex: 0 })
                        : "unhandled"
            if (err !== null) break
        }
        assert(choiceSteps >= 1 && s.pendingChoice === null, "051-1a: 対話選択をすべて完了した")
        assert(s.players.p2.field.spirits.length === 0, "051-1a: 相手スピリット2体が破壊された")
        assert(s.players.p1.field.magics.length === 0 && s.players.p1.hand.includes(CELL_MEDAL), "051-1a: フィールドのマジックを手札に戻した")

        // 3b. 破壊できなかった（BP>5000しかいない）→ フィールドマジックは戻らない
        const s2 = game("051-b")
        s2.players.p1.hand = [BELLADONNA]
        s2.players.p1.field.magics.push(createInstance(CELL_MEDAL, s2.turn, 0))
        putSpirit(s2, "p2", SEGU, 1) // BP6000
        handleAction(s2, "p1", { type: "summon", handIndex: 0 })
        assert(s2.players.p2.field.spirits.length === 1, "051-1b: BP6000はBP0にならず破壊されない")
        assert(s2.players.p1.field.magics.length === 1 && s2.players.p1.hand.length === 0, "051-1b: 破壊できなかったのでマジックは戻らない")

        // 3c. Lv2・お互いのアタックステップでフィールドにマジック配置 → ライフ+1、同名ターン1回（onceScope: "name"）
        const s3 = game("051-c")
        putSpirit(s3, "p1", BELLADONNA, 3) // Lv2
        putSpirit(s3, "p1", BELLADONNA, 3) // 同名2体目
        const atk = putSpirit(s3, "p1", VANILLA, 1)
        s3.players.p1.hand = [CELL_MEDAL, CELL_MEDAL]
        const lifeBefore = s3.players.p1.life
        toAttack(s3, "p1")
        handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
        // フラッシュで1枚目のセルメダル使用（自分フィールドに置かれる）
        handleAction(s3, "p2", { type: "pass" })
        handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s3.players.p1.life === lifeBefore + 1, "051-2: 1枚目の配置でライフ+1（同名2体いても1回）")
        // 2枚目のセルメダル使用 → 同名ターン1回なので増えない
        handleAction(s3, "p2", { type: "pass" })
        handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s3.players.p1.life === lifeBefore + 1, "051-2: 同名ターン1回なので2回目は増えない")

        // 3d. Lv1 または メインステップでは増えない
        const s4 = game("051-d")
        putSpirit(s4, "p1", BELLADONNA, 1) // Lv1
        const atk4 = putSpirit(s4, "p1", VANILLA, 1)
        s4.players.p1.hand = [CELL_MEDAL]
        toAttack(s4, "p1")
        handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
        handleAction(s4, "p2", { type: "pass" })
        handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(s4.players.p1.life === 5, "051-2: Lv1では増えない")

        const s5 = game("051-e")
        putSpirit(s5, "p1", BELLADONNA, 3) // Lv2
        s5.players.p1.hand = [CELL_MEDAL]
        s5.phase = "main"
        handleAction(s5, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
        assert(s5.players.p1.life === 5, "051-2: メインステップでは増えない")
    }

    console.log("=== 4. BS48-052 幻翼獣アケク：離れるとき1コスト召喚とブロック制限 ===")
    {
        // 4a. コスト4スピリットが相手の効果で破壊 → 手札の想獣を軽減不可の1コスト支払って召喚
        const s = game("052-a")
        putSpirit(s, "p1", AKEKU, 1)
        const target = putSpirit(s, "p1", SHIROTSUME, 1) // コスト4
        s.players.p1.hand = [SEFER] // 想獣（軽減ありだが1コスト固定）
        const reserveBefore = s.players.p1.reserve
        destroySpirit(s, "p1", target.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(s.players.p1.field.spirits.some((i) => i.cardId === SEFER), "052-1a: 想獣が1コスト召喚された")
        // 破壊されたシロツメの1コアがリザーブへ(+1)、セフェル召喚コスト1(-1)+配置コア1(-1) → reserveBefore - 1
        assert(s.players.p1.reserve === reserveBefore - 1, "052-1a: 軽減不可の1コスト支払い＋1コア配置")

        // 4b. コスト1スピリットが破壊 → 反応しない／手札に非想獣のみ → 召喚されない
        const s2 = game("052-b")
        putSpirit(s2, "p1", AKEKU, 1)
        const lowCost = putSpirit(s2, "p1", VANILLA, 1) // コスト1
        s2.players.p1.hand = [SEFER]
        destroySpirit(s2, "p1", lowCost.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(!s2.players.p1.field.spirits.some((i) => i.cardId === SEFER), "052-1b: コスト1では発動しない")

        const s3 = game("052-c")
        putSpirit(s3, "p1", AKEKU, 1)
        const target3 = putSpirit(s3, "p1", SHIROTSUME, 1) // コスト4
        s3.players.p1.hand = [VANILLA] // 非想獣のみ
        destroySpirit(s3, "p1", target3.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(!s3.players.p1.field.spirits.some((i) => i.cardId === VANILLA), "052-1c: 手札に想獣が無ければ召喚されない")

        // 4c. Lv2自分のアタックステップ：コスト2/4/8のアタックはLv1スピリット/Lv3アルティメットしかブロック不可
        const s4 = game("052-d")
        putSpirit(s4, "p1", AKEKU, 3) // Lv2
        const cost4Atk = putSpirit(s4, "p1", SHIROTSUME, 1) // コスト4
        const cost6Atk = putSpirit(s4, "p1", ECHIDNA, 1) // コスト6（対象外）
        const oppLv1 = putSpirit(s4, "p2", VANILLA, 1) // Lv1スピリット
        const oppLv2 = putSpirit(s4, "p2", VANILLA, 3) // Lv2スピリット
        const oppUltLv3 = putSpirit(s4, "p2", ULT_FREIA, 1) // Lv3アルティメット
        const oppUltLv4 = putSpirit(s4, "p2", ULT_FREIA, 3) // Lv4アルティメット
        toAttack(s4, "p1")
        assert(!tryBlock(s4, cost4Atk.instanceId, oppLv2.instanceId), "052-2: Lv2スピリットはブロック不可")
        assert(!tryBlock(s4, cost4Atk.instanceId, oppUltLv4.instanceId), "052-2: Lv4アルティメットはブロック不可")
        assert(tryBlock(s4, cost4Atk.instanceId, oppLv1.instanceId), "052-2: Lv1スピリットはブロック可能")
        const s4b = game("052-d2")
        putSpirit(s4b, "p1", AKEKU, 3)
        const cost4Atk2 = putSpirit(s4b, "p1", SHIROTSUME, 1)
        const oppUltLv3b = putSpirit(s4b, "p2", ULT_FREIA, 1)
        toAttack(s4b, "p1")
        assert(tryBlock(s4b, cost4Atk2.instanceId, oppUltLv3b.instanceId), "052-2: Lv3アルティメットはブロック可能")
        const s4c = game("052-d3")
        putSpirit(s4c, "p1", AKEKU, 3)
        const cost6Atk2 = putSpirit(s4c, "p1", ECHIDNA, 1)
        const oppLv2b = putSpirit(s4c, "p2", VANILLA, 3)
        toAttack(s4c, "p1")
        assert(tryBlock(s4c, cost6Atk2.instanceId, oppLv2b.instanceId), "052-2: コスト6は対象外なのでLv2でもブロック可能")
        void cost6Atk
        void oppUltLv3
    }

    console.log("=== 5. BS48-057 太陽獣セグ：召喚時バースト（Lv1/2スピ・Lv3/4アル攻撃不可+召喚）とアタック/ブロック時 ===")
    {
        // 5a. バースト発動：相手のスピリット召喚時発揮後 → Lv1/2スピリットとLv3/4アルティメットがアタック不可、Lv3スピリットとLv5アルティメットは可、セグ召喚
        const s = game("057-a")
        placeBurst(s, "p2", SEGU)
        const p1Lv2 = putSpirit(s, "p1", SEFER, 2) // Lv2スピリット
        const p1Lv3 = putSpirit(s, "p1", SEFER, 3) // Lv3スピリット
        const p1Ult4 = putSpirit(s, "p1", ULT_FREIA, 3) // Lv4アルティメット
        const p1Ult5 = putSpirit(s, "p1", ULT_FREIA, 5) // Lv5アルティメット
        s.players.p1.hand = [SEFER]
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p2.field.spirits.some((i) => i.cardId === SEGU), "057-1: バーストでセグがコストを支払わず召喚された")
        toAttack(s, "p1")
        assert(handleAction(s, "p1", { type: "attack", instanceId: p1Lv2.instanceId }) !== null, "057-1: 相手Lv2スピリットはアタックできない")
        assert(handleAction(s, "p1", { type: "attack", instanceId: p1Ult4.instanceId }) !== null, "057-1: 相手Lv4アルティメットはアタックできない")
        assert(handleAction(s, "p1", { type: "attack", instanceId: p1Lv3.instanceId }) === null, "057-1: 相手Lv3スピリットはアタックできる")
        s.battle = null
        assert(handleAction(s, "p1", { type: "attack", instanceId: p1Ult5.instanceId }) === null, "057-1: 相手Lv5アルティメットはアタックできる")

        // 5b. Lv2アタック時：トップがコスト2 → 相手スピリット/アルティメット1体をデッキ下へ＋手札に加える
        const s2 = game("057-b")
        const segu = putSpirit(s2, "p1", SEGU, 2) // Lv2
        putSpirit(s2, "p2", ULT_FREIA, 1)
        s2.players.p1.deck = [SEFER, VANILLA] // トップがコスト2
        toAttack(s2, "p1")
        handleAction(s2, "p1", { type: "attack", instanceId: segu.instanceId })
        assert(s2.players.p2.field.ultimates.length === 0 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === ULT_FREIA, "057-2a: コスト2オープンで相手アルティメットをデッキ下へ")
        assert(s2.players.p1.hand.includes(SEFER), "057-2a: オープンしたカードを手札に加えた")

        // 5c. Lv2アタック時：トップがコスト1 → バウンスせず手札に加えるだけ
        const s3 = game("057-c")
        const segu3 = putSpirit(s3, "p1", SEGU, 2)
        putSpirit(s3, "p2", ULT_FREIA, 1)
        s3.players.p1.deck = [VANILLA, VANILLA] // コスト1
        toAttack(s3, "p1")
        handleAction(s3, "p1", { type: "attack", instanceId: segu3.instanceId })
        assert(s3.players.p2.field.ultimates.length === 1, "057-2a: コスト1ではバウンスされない")
        assert(s3.players.p1.hand.includes(VANILLA), "057-2a: コスト1でも手札には加える")

        // 5d. Lv2ブロック時：トップがコスト4 → 相手スピリットをデッキ下へ＋手札に加える
        const s4 = game("057-d")
        const p1Atk = putSpirit(s4, "p1", VANILLA, 1)
        putSpirit(s4, "p1", ULT_FREIA, 1) // もう1体（BP高い方が自動で選ばれる → eventTarget:ignore の確認）
        const p2Segu = putSpirit(s4, "p2", SEGU, 2) // Lv2
        s4.players.p2.deck = [SHIROTSUME, VANILLA] // コスト4
        toAttack(s4, "p1")
        handleAction(s4, "p1", { type: "attack", instanceId: p1Atk.instanceId })
        handleAction(s4, "p2", { type: "pass" })
        handleAction(s4, "p1", { type: "pass" })
        handleAction(s4, "p2", { type: "block", instanceId: p2Segu.instanceId })
        assert(s4.players.p2.hand.includes(SHIROTSUME), "057-2b: ブロック時にオープンしたカードを手札に加えた")
        assert(s4.players.p1.deck.at(-1) === ULT_FREIA && s4.players.p1.field.ultimates.length === 0, "057-2b: ブロック時にアタッカー以外の相手アルティメットもデッキ下に戻せる")
    }

    console.log("=== 6. BS48-070 エジットの天使長ソプディエル：召喚条件・効果離脱耐性・合体中Lv4アンブロ ===")
    {
        // 6a. 召喚条件：ライフ6以下で可、7以上で不可
        const s = game("070-a")
        s.players.p1.hand = [SOPDIEL]
        s.players.p1.life = 7
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "070-cond: ライフ7以上なら召喚不可")
        s.players.p1.life = 6
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "070-cond: ライフ6以下なら召喚可能")

        // 6b. 相手の効果による破壊に対し、ライフ1個を自身に置いて同じ状態で残る（バトル破壊では残らない）
        const s2 = game("070-b")
        const sop = putSpirit(s2, "p1", SOPDIEL, 1) // Lv3
        sop.isRested = false
        const lifeBefore = s2.players.p1.life
        destroySpirit(s2, "p1", sop.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(s2.players.p1.field.ultimates.some((i) => i.instanceId === sop.instanceId), "070-1: 相手の効果破壊で場に残る")
        assert(!sop.isRested && sop.cores === 2 && s2.players.p1.life === lifeBefore - 1, "070-1: 回復状態のままライフ1個が自身に乗る")

        // バトル破壊では残らない
        destroySpirit(s2, "p1", sop.instanceId, "destroy", { sourcePid: "p2", battle: { attackerColors: ["red"] } })
        assert(!s2.players.p1.field.ultimates.some((i) => i.instanceId === sop.instanceId), "070-1: バトル破壊では残らない")

        // 6c. 【合体中】Lv4アタック時：ライフ1個を自身に置いてアンブロ（非合体では不可）
        const s3 = game("070-c")
        const sop3 = putSpirit(s3, "p1", SOPDIEL, 2) // Lv4
        attachBrave(s3, "p1", sop3, createInstance(IBIS_BIRD, s3.turn, 0))
        const oppBlocker = putSpirit(s3, "p2", VANILLA, 1)
        const life3 = s3.players.p1.life
        toAttack(s3, "p1")
        assert(!tryBlock(s3, sop3.instanceId, oppBlocker.instanceId), "070-2: 合体中Lv4アタック時はブロックされない")
        assert(s3.players.p1.life === life3 - 1 && sop3.cores === 3, "070-2: 合体中Lv4アタック時にライフ1個を自身へ")

        // 非合体Lv4では発動しない
        const s4 = game("070-d")
        const sop4 = putSpirit(s4, "p1", SOPDIEL, 2) // Lv4・非合体
        const oppBlocker4 = putSpirit(s4, "p2", VANILLA, 1)
        toAttack(s4, "p1")
        assert(tryBlock(s4, sop4.instanceId, oppBlocker4.instanceId), "070-2: 非合体では発動せずブロック可能")
        assert(s4.players.p1.life === 5, "070-2: 非合体ではライフを動かさない")
    }

    console.log("=== 7. BS48-087 アプロディーテの神華神殿：系統天渡・フラッシュBP0バウンス・楽族マジック使用時ドロー ===")
    {
        // 7a. 場の外でも系統「天渡」を持つ
        const s0 = game("087-a")
        assert(cardHasFamily(s0, "p1", getCard(TEMPLE), "天渡"), "087-1: 場の外でも系統「天渡」を持つ")

        // 7b. フラッシュ『お互いのアタックステップ』疲労でBP0相手をデッキ下へ／BP>0のみなら不発で疲労しない
        const s = game("087-b")
        const temple = putNexus(s, "p1", TEMPLE, 0) // Lv1
        const atk = putSpirit(s, "p1", VANILLA, 1)
        const oppSp = putSpirit(s, "p2", VANILLA, 1)
        s.timedEffects.push({
            ownerPid: "p1",
            sourceCardId: BELLADONNA,
            until: "turn",
            target: { kind: "instance", instanceId: oppSp.instanceId },
            content: [{ type: "bp", amount: -5000 }],
        })
        refreshLevelAsOverrides(s)
        toAttack(s, "p1")
        handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "activateAbility", instanceId: temple.instanceId, effectId: "BS48-087-e2" })
        assert(temple.isRested && s.players.p2.field.spirits.length === 0, "087-2: ネクサス疲労でBP0相手をデッキ下へ")

        // BP>0相手のみ → 後半不発なので疲労しない
        const s2 = game("087-c")
        const temple2 = putNexus(s2, "p1", TEMPLE, 0)
        const atk2 = putSpirit(s2, "p1", VANILLA, 1)
        putSpirit(s2, "p2", VANILLA, 1) // BP1000
        toAttack(s2, "p1")
        handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "activateAbility", instanceId: temple2.instanceId, effectId: "BS48-087-e2" })
        assert(!temple2.isRested && s2.players.p2.field.spirits.length === 1, "087-2: BP0相手がいなければ疲労せず不発")

        // 7c. Lv2『お互いのアタックステップ』楽族マジック使用時1ドロー（重複不可）／非楽族マジックではドローしない
        const s3 = game("087-d")
        putNexus(s3, "p1", TEMPLE, 1) // Lv2
        putNexus(s3, "p1", TEMPLE, 1) // Lv2（2枚目・重複不可の確認）
        const atk3 = putSpirit(s3, "p1", VANILLA, 1)
        s3.players.p1.hand = [GAKUZOKU_MAGIC, NORMAL_MAGIC]
        toAttack(s3, "p1")
        handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
        handleAction(s3, "p2", { type: "pass" })
        handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) // 楽族マジック
        assert(s3.players.p1.hand.length === 2, "087-3: 楽族マジック使用で1ドロー（2枚あっても重複しない）")
        // 非楽族マジック使用 → ドローしない
        handleAction(s3, "p2", { type: "pass" })
        handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) // NORMAL_MAGIC
        assert(s3.players.p1.hand.length === 1, "087-3: 楽族以外のマジックではドローしない")
    }

    console.log("=== 8. BS48-RV005 幻獣神姫エキドゥナ：【神聖命】・楽族/想獣残存・Lv3楽族マジック無償使用 ===")
    {
        // 8a. 【神聖命】：ライフ2→3で回復、同ターン2回目アタックはライフ3→4で回復せず、初回ライフ3→4でも回復しない
        const s = game("rv005-a")
        s.players.p1.life = 2
        const echi = putSpirit(s, "p1", ECHIDNA, 1)
        toAttack(s, "p1")
        handleAction(s, "p1", { type: "attack", instanceId: echi.instanceId })
        assert(s.players.p1.life === 3 && !echi.isRested, "RV005-1: ライフ2→3（3以下）で回復する")
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        // 2回目アタック（ライフ3→4＆ターン1回済み）
        handleAction(s, "p1", { type: "attack", instanceId: echi.instanceId })
        assert(s.players.p1.life === 4 && echi.isRested, "RV005-1: 2回目アタックは回復しない")

        // 初回でもライフ3→4なら回復しない（Q7740）
        const s2 = game("rv005-b")
        s2.players.p1.life = 3
        const echi2 = putSpirit(s2, "p1", ECHIDNA, 1)
        toAttack(s2, "p1")
        handleAction(s2, "p1", { type: "attack", instanceId: echi2.instanceId })
        assert(s2.players.p1.life === 4 && echi2.isRested, "RV005-1: ライフ3→4（4以上）なら初回でも回復しない")

        // 8b. Lv2『お互いのアタックステップ』楽族/想獣が相手の効果で破壊されたとき疲労残存（非該当系統・メインステップ・バトル破壊は不可）
        const s3 = game("rv005-c")
        putSpirit(s3, "p1", ECHIDNA, 2) // Lv2
        const allySoju = putSpirit(s3, "p1", SEFER, 1) // 想獣
        const allyOther = putSpirit(s3, "p1", VANILLA, 1) // 非楽族・非想獣
        toAttack(s3, "p1")
        destroySpirit(s3, "p1", allySoju.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(s3.players.p1.field.spirits.some((i) => i.instanceId === allySoju.instanceId) && allySoju.isRested, "RV005-2: 想獣が相手の効果破壊で疲労状態で残る")
        destroySpirit(s3, "p1", allyOther.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(!s3.players.p1.field.spirits.some((i) => i.instanceId === allyOther.instanceId), "RV005-2: 楽族/想獣以外は残らない")

        // メインステップでは残らない
        const s4 = game("rv005-d")
        putSpirit(s4, "p1", ECHIDNA, 2) // Lv2
        const allyMain = putSpirit(s4, "p1", SEFER, 1)
        s4.phase = "main"
        destroySpirit(s4, "p1", allyMain.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
        assert(!s4.players.p1.field.spirits.some((i) => i.instanceId === allyMain.instanceId), "RV005-2: メインステップでは残らない")

        // 8c. Lv3『お互いのアタックステップ』ターン1回、手札の楽族マジックを無償使用（非楽族・2回目・Lv2は不可）
        const s5 = game("rv005-e")
        const echi3 = putSpirit(s5, "p1", ECHIDNA, 3) // Lv3
        s5.players.p1.hand = [GAKUZOKU_MAGIC, GAKUZOKU_MAGIC]
        s5.players.p1.reserve = 0 // 0コアでも無償使用できる
        toAttack(s5, "p1")
        handleAction(s5, "p1", { type: "attack", instanceId: echi3.instanceId })
        handleAction(s5, "p2", { type: "pass" })
        handleAction(s5, "p1", { type: "activateAbility", instanceId: echi3.instanceId, effectId: "BS48-RV005-e3" })
        assert(s5.players.p1.hand.length === 1 && s5.players.p1.trashCards.includes(GAKUZOKU_MAGIC), "RV005-3: 楽族マジックをコスト0で使用した")
        // ターン1回なので2回目は使えない
        handleAction(s5, "p2", { type: "pass" })
        handleAction(s5, "p1", { type: "activateAbility", instanceId: echi3.instanceId, effectId: "BS48-RV005-e3" })
        assert(s5.players.p1.hand.length === 1, "RV005-3: ターンに1回なので2回目は使えない")

        // 手札に非楽族マジックしか無い場合は使えない
        const s6 = game("rv005-f")
        const echi6 = putSpirit(s6, "p1", ECHIDNA, 3) // Lv3
        s6.players.p1.hand = [NORMAL_MAGIC]
        s6.players.p1.reserve = 0
        toAttack(s6, "p1")
        handleAction(s6, "p1", { type: "attack", instanceId: echi6.instanceId })
        handleAction(s6, "p2", { type: "pass" })
        handleAction(s6, "p1", { type: "activateAbility", instanceId: echi6.instanceId, effectId: "BS48-RV005-e3" })
        assert(s6.players.p1.hand.length === 1 && s6.players.p1.hand[0] === NORMAL_MAGIC, "RV005-3: 楽族以外のマジックは無償使用できない")
    }

    // フィールド上の系統「天渡」確認
    {
        const s = game("family-check")
        const t = putNexus(s, "p1", TEMPLE, 0)
        assert(spiritHasFamily(s, "p1", t, "天渡"), "087-1: フィールド上でも系統「天渡」を持つ")
    }

    console.log("すべてのチェックに合格しました 🎉（part2124）")
} finally {
    CARD_DB.delete(GAKUZOKU_MAGIC)
}
