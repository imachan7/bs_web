// smoke パート2099（CB07-u04：部品待ちの続き8枚）
// CB07-025 / CB07-034 / CB07-040 / CB07-049 / CB07-057 / CB07-CP01 / CB07-CP02 / CB07-CP03
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    resolveAction,
} from "./helpers"
import { endTurn, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { canBlock } from "../../shared/block"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { kourinCheckCard } from "../../shared/rules/kourin"
import { summonDenial as sharedSummonDenial } from "../../shared/rules/summonGate"
import { summonDenial as serverSummonDenial } from "../../server/src/logic/summonGate"
import { effectiveCost } from "../../shared/cost"

const MAILDRAMON = "CB07-025" // メイルドラモン
const MAKURAMON = "CB07-034" // マクラモン
const CATURAMON = "CB07-040" // チャツラモン
const DIGIGNOME = "CB07-049" // デジノーム
const RED_CARD = "CB07-057" // レッドカード
const TAKATO = "CB07-CP01" // 松田 啓人
const JENRYA = "CB07-CP02" // 李 健良
const RUKI = "CB07-CP03" // 牧野 留姫

// 補助カード
const GUILMON = "CB07-001" // 赤・成長期 コスト3
const GROWMON = "CB07-004" // 赤・成熟期 コスト4
const MIHIRAMON = "CB07-005" // 赤・完全体 コスト5
const ZHUQIAOMON = "CB07-008" // 赤・究極体 コスト8
const GUARDROMON = "CB07-022" // 白・成熟期 コスト4
const PAJIRAMON = "CB07-024" // 白・完全体 コスト6
const CULUMON = "CB07-048" // クルモン
const DUKEMON = "CB07-X01" // デュークモン（Lv1 BP7000 / Lv2 BP10000 / Lv3 BP13000）
const SAKUYAMON = "CB07-X06" // サクヤモン
const VANILLA = "BS01-002" // 赤コスト1・BP1000
const FLAME_TEMP = "BS01-122" // 赤マジック（BP3000以下破壊）
const POISON_SHOOT = "BS01-129" // 紫マジック（コア1個リザーブへ）
const TRASH_TO_DECK = "BS04-105" // トラッシュのスピリット5枚をデッキ下に戻すマジック
const BUSTER_DRAGON = "BS10-061" // 機竜ブレイヴ
const NO_SUMMON_NEXUS = "SD03-014" // スピリット/ネクサス/マジックの効果でスピリット召喚不可
const NO_KOURIN_SP = "CB05-055" // ダークタワー：『相手のターン』お互い《煌臨》不可
const OTAMAMON = "CB02-044" // オタマモン Lv2：『相手のメインステップ』相手は効果でコストを支払わずにスピリットを召喚できない

function createGame() {
    const s = rawCreateGame("g2099", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 2
    s.phase = "main"
    s.interactiveTargets = true
    return s
}

function inst(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function resolveAll(state: ReturnType<typeof createGame>, pickOption?: (opts: string[]) => string) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 25) {
        const ch = state.pendingChoice
        if (ch.orderPick) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys })
            assert(err === null, `順番選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const opt = pickOption ? pickOption(ch.options) : ch.options[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: opt })
            assert(err === null, `オプション選択が通ること: ${err}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            if (ch.selectedIds !== undefined) {
                const nextId = ch.candidates.find((id) => !ch.selectedIds!.includes(id))
                const err = nextId !== undefined
                    ? handleAction(state, ch.pid, { type: "resolveChoice", instanceId: nextId })
                    : handleAction(state, ch.pid, { type: "resolveChoice" })
                assert(err === null, `複数対象選択が通ること: ${err}`)
            } else {
                const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
                assert(err === null, `対象選択が通ること: ${err}`)
            }
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! })
            assert(err === null, `カード選択が通ること: ${err}`)
        } else {
            assert(false, `想定外の pendingChoice: ${ch.kind}`)
            break
        }
        guard++
    }
}

function declineChoice(state: ReturnType<typeof createGame>) {
    const ch = state.pendingChoice
    assert(ch !== null, "任意確認の選択待ちになっていること")
    const noOpt = ch!.options?.find((o) =>
        o.includes("いいえ") ||
        o.includes("しない") ||
        o.includes("使わない") ||
        o.includes("置かない") ||
        o.includes("加えない") ||
        o.includes("破棄しない") ||
        o.includes("召喚しない") ||
        o.includes("指定しない") ||
        o.includes("戻さない"),
    )
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `辞退選択が通ること: ${err}`)
        return
    }
    assert(ch!.optional === true, `辞退できる選択待ちであること（options=${JSON.stringify(ch!.options)}）`)
    const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
    assert(err === null, `スキップ辞退が通ること: ${err}`)
}

// ============================================================
// 1. CB07-025 メイルドラモン（FCB07-4）
// ============================================================
function testMaildramon() {
    // 1a: フラッシュ【アーマー進化：成長期/成熟期】
    {
        const s = createGame()
        const guil = inst(GUILMON, 1)
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(guil, attacker)
        s.players.p1.hand = [MAILDRAMON]
        s.players.p1.reserve = 5
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        const opts = handUsageOptions(s, "p1", 0)
        assert(opts.some((o) => o.kind === "handAbility"), "成長期がいればアーマー進化が使用可能であること")
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-025-e1" }) === null, "アーマー進化発動")
        resolveAll(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MAILDRAMON), "メイルドラモンが召喚されていること")
        assert(s.players.p1.hand.includes(GUILMON), "ギルモンが手札に戻っていること")
    }

    // 1b: 成長期/成熟期がいなければ【アーマー進化】不可
    {
        const s = createGame()
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(attacker)
        s.players.p1.hand = [MAILDRAMON]
        s.players.p1.reserve = 5
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-025-e1" }) !== null, "成長期/成熟期がいなければアーマー進化は不可であること")
    }

    // 1c: 召喚時：デッキ上1枚破棄→そのコスト以下の相手スピリットを手札に戻すことで破棄したそのカードを手札に加える（トラッシュに別カードがあっても破棄したカードのみ戻る）
    {
        const s = createGame()
        s.players.p1.reserve = 8
        s.players.p1.hand = [MAILDRAMON]
        s.players.p1.trashCards = [VANILLA] // 事前に別カードがトラッシュにある
        s.players.p1.deck = [GROWMON, VANILLA] // 上から破棄されるのは GROWMON（コスト4）
        const oppCost3 = inst(GUILMON, 1) // コスト3（<= 4 なので対象）
        const oppCost6 = inst(PAJIRAMON, 1) // コスト6（> 4 なので対象外）
        s.players.p2.field.spirits.push(oppCost3, oppCost6)
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "メイルドラモン召喚")
        resolveAll(s)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost3.instanceId), "コスト3の相手スピリットが手札に戻っていること")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost6.instanceId), "コスト6の相手スピリットは場に残ること")
        assert(s.players.p1.hand.includes(GROWMON), "破棄したグラウモンが手札に加わること")
        assert(s.players.p1.trashCards.includes(VANILLA) && !s.players.p1.trashCards.includes(GROWMON), "元からトラッシュにあったカードは残ること")
    }

    // 1d: アタック時：破棄したコスト以下の相手スピリットがいなければ手札に戻らずトラッシュに残る
    {
        const s = createGame()
        const mail = inst(MAILDRAMON, 1)
        s.players.p1.field.spirits.push(mail)
        s.players.p1.hand = []
        s.players.p1.deck = [VANILLA, VANILLA] // コスト1を破棄
        const oppCost4 = inst(GROWMON, 1) // コスト4 > 1
        s.players.p2.field.spirits.push(oppCost4)
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: mail.instanceId }) === null, "メイルドラモンアタック")
        resolveAll(s)
        assert(s.players.p2.field.spirits.length === 1, "コスト超過の相手スピリットは戻らないこと")
        assert(s.players.p1.hand.length === 0, "バウンスできなければ破棄したカードは手札に加わらないこと")
        assert(s.players.p1.trashCards.includes(VANILLA), "破棄したカードはトラッシュに残ること")
    }

    // 1e: Lv2【重装甲：紫/白】
    {
        const s = createGame()
        const mailLv2 = inst(MAILDRAMON, 3) // Lv2
        s.players.p1.field.spirits.push(mailLv2)
        s.players.p2.hand = [POISON_SHOOT]
        s.players.p2.reserve = 5
        s.turnPlayer = "p2"
        assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "紫マジック使用")
        resolveAll(s)
        assert(mailLv2.cores === 3, "Lv2重装甲：紫で紫マジックのコア除去を受けないこと")
    }
}

// ============================================================
// 2. CB07-034 マクラモン（FCB07-5）
// ============================================================
function testMakuramon() {
    // 2a: 召喚時ドロー（自分の完全体スピリット1体につき1ドロー・ターンに1回）
    {
        const s = createGame()
        s.players.p1.field.spirits.push(inst(MIHIRAMON, 1)) // 完全体1体
        s.players.p1.hand = [MAKURAMON, MAKURAMON]
        s.players.p1.reserve = 10
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "マクラモン1体目召喚")
        resolveAll(s)
        // 残り手札1枚 + 完全体2体(ミヒラモン+マクラモン)ぶん2ドロー = 3枚
        assert(s.players.p1.hand.length === 3, `完全体2体ぶん2ドローすること (actual=${s.players.p1.hand.length})`)
        const idx2 = s.players.p1.hand.indexOf(MAKURAMON)
        assert(handleAction(s, "p1", { type: "summon", handIndex: idx2, cores: 1 }) === null, "マクラモン2体目召喚")
        resolveAll(s)
        // ターンに1回なのでドローしない（3 - 1 = 2枚）
        assert(s.players.p1.hand.length === 2, `同名2体目はターン1回制限でドローしないこと (actual=${s.players.p1.hand.length})`)
    }

    // 2b: Lv2フラッシュ：自分の手元のクルモンをデッキ下に戻して完全体を無償召喚
    {
        const s = createGame()
        const maku = inst(MAKURAMON, 3) // Lv2
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(maku, attacker)
        s.players.p1.tegamoto.push(CULUMON)
        s.players.p1.hand = [MIHIRAMON]
        s.players.p1.reserve = 3
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: maku.instanceId, effectId: "CB07-034-e2" }) === null, "マクラモンLv2フラッシュ起動(自手元)")
        resolveAll(s)
        assert(!s.players.p1.tegamoto.includes(CULUMON), "自手元のクルモンが移動していること")
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === CULUMON, "クルモンが自分のデッキ下に戻っていること")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MIHIRAMON), "完全体ミヒラモンが無償召喚されていること")
    }

    // 2c: 相手の手元のクルモンを相手のデッキ下に戻して究極体を無償召喚
    {
        const s = createGame()
        const maku = inst(MAKURAMON, 3)
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(maku, attacker)
        s.players.p2.tegamoto.push(CULUMON)
        s.players.p1.hand = [ZHUQIAOMON]
        s.players.p1.reserve = 3
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: maku.instanceId, effectId: "CB07-034-e2" }) === null, "マクラモンLv2フラッシュ起動(相手手元)")
        resolveAll(s)
        assert(!s.players.p2.tegamoto.includes(CULUMON), "相手手元のクルモンが移動していること")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === CULUMON, "クルモンが相手のデッキ下に戻っていること")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZHUQIAOMON), "究極体スーツェーモンが無償召喚されていること")
    }

    // 2d: フィールドのクルモンと手元のクルモンの両方がいるとき1回の選択で両方から選べること
    {
        const s = createGame()
        const maku = inst(MAKURAMON, 3)
        const oppCulu = inst(CULUMON, 1)
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(maku, attacker)
        s.players.p1.tegamoto.push(CULUMON)
        s.players.p2.field.spirits.push(oppCulu)
        s.players.p1.hand = [MIHIRAMON]
        s.players.p1.reserve = 3
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: maku.instanceId, effectId: "CB07-034-e2" }) === null, "マクラモンLv2フラッシュ起動(混在)")
        assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.optionCards?.length ?? 0) === 2, "手元とフィールドの両方のクルモンが1つの選択に並ぶこと")
        // 2番目（相手フィールドのクルモン）を選ぶ
        const opt2 = s.pendingChoice!.options![1]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: opt2 }) === null, "相手フィールドのクルモンを選択")
        resolveAll(s)
        assert(s.players.p1.tegamoto.includes(CULUMON), "選ばれなかった自手元のクルモンは残ること")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCulu.instanceId), "選ばれた相手フィールドのクルモンが場から離れること")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === CULUMON, "相手フィールドのクルモンが相手のデッキ下に戻ること")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MIHIRAMON), "ミヒラモンが無償召喚されること")
    }

    // 2e: Lv1やクルモン不在では起動不可
    {
        const s = createGame()
        const makuLv1 = inst(MAKURAMON, 1)
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(makuLv1, attacker)
        s.players.p1.tegamoto.push(CULUMON)
        s.players.p1.hand = [MIHIRAMON]
        s.players.p1.reserve = 3
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: makuLv1.instanceId, effectId: "CB07-034-e2" }) !== null, "Lv1では起動不可であること")
    }
}

// ============================================================
// 3. CB07-040 チャツラモン（FCB07-6）
// ============================================================
function testCaturamon() {
    // 3a: アタック時：相手が破棄を選ぶ→相手手札-1、自分ドローなし＋Lv2効果で自分の完全体が回復（ターン1回）
    {
        const s = createGame()
        const catura = inst(CATURAMON, 3) // Lv2
        const mihira = inst(MIHIRAMON, 1)
        mihira.isRested = true
        s.players.p1.field.spirits.push(catura, mihira)
        s.players.p1.hand = []
        s.players.p2.hand = [VANILLA, GROWMON]
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: catura.instanceId }) === null, "チャツラモンアタック")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "破棄するかどうかの選択が相手(p2)に届くこと")
        // 相手が破棄を承諾
        assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "相手が破棄を承諾")
        resolveAll(s)
        assert(s.players.p2.hand.length === 1, "相手の手札が1枚破棄されていること")
        assert(s.players.p1.hand.length === 0, "相手が破棄したので自分はドローしないこと")
        assert(!catura.isRested || !mihira.isRested, "相手の手札が減少したことでLv2効果により完全体スピリットが回復すること")
    }

    // 3b: アタック時：相手が破棄を辞退→相手手札変わらず、自分が1ドロー
    {
        const s = createGame()
        const catura = inst(CATURAMON, 1) // Lv1
        s.players.p1.field.spirits.push(catura)
        s.players.p1.hand = []
        s.players.p2.hand = [VANILLA]
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: catura.instanceId }) === null, "チャツラモンアタック")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "相手(p2)に確認が届くこと")
        declineChoice(s)
        resolveAll(s)
        assert(s.players.p2.hand.length === 1, "相手が辞退したので相手手札は減らないこと")
        assert(s.players.p1.hand.length === 1, "相手が破棄しなかったので自分が1ドローすること")
    }

    // 3c: 相手手札0枚→自動的に自分が1ドロー
    {
        const s = createGame()
        const catura = inst(CATURAMON, 1)
        s.players.p1.field.spirits.push(catura)
        s.players.p1.hand = []
        s.players.p2.hand = []
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: catura.instanceId }) === null, "チャツラモンアタック(相手手札0)")
        resolveAll(s)
        assert(s.players.p1.hand.length === 1, "相手手札0枚でも1ドローすること")
    }

    // 3d: Q13494 相手の手札が効果を受けない→破棄できず自分が1ドロー
    {
        const s = createGame()
        const catura = inst(CATURAMON, 1)
        s.players.p1.field.spirits.push(catura)
        s.players.p1.hand = []
        s.players.p2.hand = [VANILLA]
        s.players.p2.field.nexuses.push(inst("BS20-070", 0)) // 鏡面世界への入口：手札は相手の効果を受けない
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: catura.instanceId }) === null, "チャツラモンアタック(相手手札保護)")
        resolveAll(s)
        assert(s.players.p2.hand.length === 1, "手札保護中は相手の手札が破棄されないこと")
        assert(s.players.p1.hand.length === 1, "Q13494: 相手が破棄できないため自分が1ドローすること")
    }
}

// ============================================================
// 4. CB07-049 デジノーム（FCB07-10）
// ============================================================
function testDigignome() {
    // 4a: 手元のデジノームは成長期召喚時のみ6色シンボルとして軽減し、非成長期には軽減しない
    {
        const s = createGame()
        s.players.p1.tegamoto.push(DIGIGNOME)
        // ギルモン（赤・成長期・コスト3・軽減赤1）→ 軽減1が効いてコスト2
        const guilCost = effectiveCost(s, "p1", getCard(GUILMON))
        assert(guilCost === 2, `手元のデジノームで赤・成長期ギルモンのコストが2に軽減されること (actual=${guilCost})`)
        // グラウモン（赤・成熟期・コスト4・軽減赤2）→ 非成長期なので軽減なし(コスト4)
        const growCost = effectiveCost(s, "p1", getCard(GROWMON))
        assert(growCost === 4, `非成長期(成熟期)の召喚にはデジノームの軽減が効かないこと (actual=${growCost})`)
    }

    // 4b: メイン【アクセル：コスト2(神1)】5枚オープン→テイマーネクサス1枚＋ディーアーク1枚を手札へ、残りデッキ下、手元へ
    {
        const s = createGame()
        const dArkCard = getCard(VANILLA)
        const origName = dArkCard.name
        dArkCard.name = "ディーアーク"
        try {
            s.players.p1.hand = [DIGIGNOME]
            s.players.p1.reserve = 5
            s.players.p1.deck = [TAKATO, VANILLA, GROWMON, MIHIRAMON, PAJIRAMON, GUARDROMON]
            const opts = handUsageOptions(s, "p1", 0)
            assert(opts.some((o) => o.kind === "handAbility"), "メインでデジノームのアクセルが使用可能であること")
            assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-049-e2" }) === null, "デジノームアクセル使用")
            resolveAll(s)
            assert(s.players.p1.hand.includes(TAKATO), "系統「テイマー」のネクサス(松田 啓人)を手札に加えること")
            assert(s.players.p1.hand.includes(VANILLA), "カード名「ディーアーク」を手札に加えること")
            assert(s.players.p1.tegamoto.includes(DIGIGNOME), "発揮後にデジノームが手元に置かれること")
            assert(s.players.p1.deck.length === 4, `残り3枚がデッキ下に戻りデッキが4枚であること (actual=${s.players.p1.deck.length})`)
        } finally {
            dArkCard.name = origName
        }
    }
}

// ============================================================
// 5. CB07-057 レッドカード（FCB07-13）
// ============================================================
function testRedCard() {
    // 5a: メインでフィールドに置き、エンドステップに成長期〜究極体がいなければ破棄、いれば残る
    {
        const s = createGame()
        s.players.p1.hand = [RED_CARD]
        s.players.p1.reserve = 5
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "レッドカードメイン使用")
        resolveAll(s)
        assert(s.players.p1.field.magics.some((m) => m.cardId === RED_CARD), "レッドカードがフィールドに置かれていること")
        // 成長期〜究極体がいない状態でエンドステップへ
        s.phase = "attack"
        endTurn(s)
        resolveAll(s)
        assert(!s.players.p1.field.magics.some((m) => m.cardId === RED_CARD), "成長期〜究極体がいなければ自エンドステップに破棄されること")
        assert(s.players.p1.trashCards.includes(RED_CARD), "破棄されたレッドカードがトラッシュにあること")
    }
    {
        const s = createGame()
        s.players.p1.field.spirits.push(inst(GUILMON, 1))
        s.players.p1.hand = [RED_CARD]
        s.players.p1.reserve = 5
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "レッドカードメイン使用(成長期あり)")
        resolveAll(s)
        s.phase = "attack"
        endTurn(s)
        resolveAll(s)
        assert(s.players.p1.field.magics.some((m) => m.cardId === RED_CARD), "成長期がいれば自エンドステップでもフィールドに残ること")
    }

    // 5b: トラッシュのカードをデッキに戻せない（お互い）
    {
        const s = createGame()
        s.players.p1.field.magics.push(inst(RED_CARD, 0))
        s.players.p1.trashCards = [VANILLA, GUILMON, GROWMON]
        s.players.p1.hand = [TRASH_TO_DECK]
        s.players.p1.reserve = 10
        const deckBefore = s.players.p1.deck.length
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "トラッシュ回収マジック使用")
        resolveAll(s)
        assert(s.players.p1.deck.length === deckBefore, "レッドカード中はトラッシュのカードをデッキに戻せないこと")
        assert(s.players.p1.trashCards.includes(GUILMON), "トラッシュのスピリットがそのまま残ること")
    }

    // 5c: 相手の「召喚できない」「《煌臨》できない」効果が発揮されない（共有・サーバー両方）＋Q26277 耐性持ち相手の禁止は依然効く
    {
        const s = createGame()
        s.players.p1.field.magics.push(inst(RED_CARD, 0))
        // 相手の「効果でスピリットを召喚できない」(SD03-014) と「《煌臨》できない」(CB05-055)
        s.players.p2.field.nexuses.push(inst(NO_SUMMON_NEXUS, 1))
        s.players.p2.field.nexuses.push(inst(NO_KOURIN_SP, 1))
        assert(sharedSummonDenial(s, { pid: "p1", cardId: GUILMON, from: "hand", cause: "effect" }, { instanceId: null, type: "spirit", colors: ["red"], ownerPid: "p1" } as never) === null, "共有summonDenial: レッドカードにより相手の召喚不可が無効化されること")
        assert(serverSummonDenial(s, { pid: "p1", cardId: GUILMON, from: "hand", cause: "effect", effectSource: { instanceId: null, type: "spirit", colors: ["red"], ownerPid: "p1" } as never }) === null, "サーバーsummonDenial: レッドカードにより相手の召喚不可が無効化されること")
        const target = inst(MIHIRAMON, 1) // コスト5
        s.players.p1.field.spirits.push(target)
        enableSoulCore(s)
        // 使えるタイミングはこの節の対象ではないので見ない形で渡す
        const mode = { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "byEffect" } as const
        assert(typeof kourinCheckCard(s, "p1", DUKEMON, mode, target.instanceId) !== "string", "共有kourinCheckCard: レッドカードにより相手の《煌臨》不可が無効化されること")

        // 動かない場面：レッドカードが無ければ、どちらも止まる
        s.players.p1.field.magics = []
        assert(typeof kourinCheckCard(s, "p1", DUKEMON, mode, target.instanceId) === "string", "レッドカードが無ければ《煌臨》できないこと")
        assert(serverSummonDenial(s, { pid: "p1", cardId: GUILMON, from: "hand", cause: "effect", effectSource: { instanceId: null, type: "spirit", colors: ["red"], ownerPid: "p1" } as never }) !== null, "レッドカードが無ければ効果で召喚できないこと")
    }

    // 5c-2: Q26277 このマジックの効果を受けない相手のスピリットの「召喚できない」は止められない
    for (const immune of [false, true]) {
        const s = createGame()
        s.players.p1.field.magics.push(inst(RED_CARD, 0))
        const ota = inst(OTAMAMON, 3)
        s.players.p2.field.spirits.push(ota)
        if (immune) resolveAction(s, "p2", ota, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "immune", against: ["magic"] }] })
        const denial = serverSummonDenial(s, { pid: "p1", cardId: GUILMON, from: "hand", cause: "effect", effectSource: { instanceId: null, type: "spirit", colors: ["red"], ownerPid: "p1" } as never })
        assert((denial !== null) === immune, `Q26277: 相手のオタマモンが${immune ? "マジックの効果を受けないなら召喚できないまま" : "普通なら召喚できる"}（${denial ?? "なし"}）`)
    }

    // 5b-2: お互い、効果でライフに[ソウルコア]以外のコアを置けない。レッドカードが無ければ置ける
    for (const withCard of [true, false]) {
        const s = createGame()
        if (withCard) s.players.p1.field.magics.push(inst(RED_CARD, 0))
        for (const pid of ["p1", "p2"] as const) {
            const before = s.players[pid].life
            resolveAction(s, pid, null, { type: "placeCores", from: "void", to: "life", count: 1 })
            assert(s.players[pid].life === before + (withCard ? 0 : 1), `レッドカード${withCard ? "あり：ライフは増えない" : "なし：ライフが増える"}（${pid}）`)
        }
    }

    // 5d: フラッシュ：BP+3000
    {
        const s = createGame()
        const sp = inst(VANILLA, 1)
        s.players.p1.field.spirits.push(sp)
        s.players.p1.hand = [RED_CARD]
        s.players.p1.reserve = 5
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        const bpBefore = effectiveBp(s, "p1", sp)
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "レッドカードフラッシュ使用")
        resolveAll(s)
        assert(effectiveBp(s, "p1", sp) === bpBefore + 3000, "フラッシュでBP+3000されること")
    }
}

// ============================================================
// 6. CB07-CP01 松田 啓人（FCB07-16）
// ============================================================
function testTakato() {
    // 6a: 《神託》赤＆成長期〜究極体 と 機竜ブレイヴ に反応し、白スピリットには反応しない
    {
        const s = createGame()
        const gw = inst(TAKATO, 0)
        s.players.p1.field.grandwalkers.push(gw)
        s.players.p1.hand = [GUILMON, BUSTER_DRAGON, GUARDROMON]
        s.players.p1.reserve = 15
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "赤・成長期召喚")
        resolveAll(s)
        assert(gw.cores === 1, "赤・成長期召喚で神託コア+1")
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "機竜ブレイヴ召喚")
        resolveAll(s)
        assert(gw.cores === 2, "機竜ブレイヴ召喚で神託コア+1")
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "白・成熟期召喚")
        resolveAll(s)
        assert(gw.cores === 2, "白スピリットでは神託しないこと")
    }

    // 6b: 【神技：2】BP+3000、BP10000以上なら任意1ドロー（10000未満ならドローしない）
    {
        const s = createGame()
        const gw = inst(TAKATO, 4)
        const duke = inst(DUKEMON, 1) // Lv1 BP9000 -> +3000 = 12000
        const small = inst(VANILLA, 1) // Lv1 BP1000 -> +3000 = 4000
        s.players.p1.field.grandwalkers.push(gw)
        s.players.p1.field.spirits.push(duke, small)
        s.players.p1.hand = []
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: small.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        // 1回目: デュークモン(BP9000→12000)対象 → 1ドロー
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP01-e1" }) === null, "神技起動(デュークモン)")
        assert(s.pendingChoice?.kind === "target", "対象選択が出ること")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: duke.instanceId }) === null, "デュークモンを選択")
        resolveAll(s)
        assert(effectiveBp(s, "p1", duke) === 12000, "デュークモンのBPが12000になること")
        assert(s.players.p1.hand.length === 1, "BP10000以上で1ドローすること")
        assert(gw.cores === 2, "創界神コアが2減っていること")
        // 2回目: バニラ(BP1000→4000)対象 → ドローなし
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP01-e1" }) === null, "神技起動(バニラ)")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: small.instanceId }) === null, "バニラを選択")
        resolveAll(s)
        assert(s.players.p1.hand.length === 1, "BP10000未満なのでドローしないこと")
    }

    // 6c: 【神域】Lv2 自アタックステップフラッシュ ターン1回：コア5個をアタック中のデュークモンへ→相手ライフ2個までリザーブ
    {
        const s = createGame()
        const gw = inst(TAKATO, 10) // Lv2 (維持5)
        const duke = inst(DUKEMON, 1)
        const other = inst(VANILLA, 1)
        s.players.p1.field.grandwalkers.push(gw)
        s.players.p1.field.spirits.push(duke, other)
        toAttackPhase(s)
        // デュークモン以外がアタック中は起動不可
        assert(handleAction(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "バニラアタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP01-e2" }) !== null, "アタック中のデュークモンがいなければ神域は起動不可")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        // デュークモンでアタック → 神域起動成功
        assert(handleAction(s, "p1", { type: "attack", instanceId: duke.instanceId }) === null, "デュークモンアタック")
        resolveAll(s)
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        const lifeBefore = s.players.p2.life
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP01-e2" }) === null, "松田 啓人の神域起動")
        resolveAll(s, (opts) => opts.at(-1)!) // ライフは最大の2個
        assert(gw.cores === 5, "松田 啓人からコア5個が移動していること")
        assert(duke.cores === 6, "アタック中のデュークモンにコア5個が置かれていること")
        assert(s.players.p2.life === lifeBefore - 2, "相手ライフ2個がリザーブへ置かれていること")
        // ターン1回なので2回目は不可
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP01-e2" }) !== null, "ターン1回制限で2回目は起動不可")
    }
}

// ============================================================
// 7. CB07-CP02 李 健良（FCB07-16）
// ============================================================
function testJenrya() {
    // 7a: 【神技：2】BP+3000、BP10000以上なら対象ごとにターン1回回復（同じ対象2回目は回復せず、別対象は回復する）
    {
        const s = createGame()
        const gw = inst(JENRYA, 6)
        const sp1 = inst(DUKEMON, 1) // BP9000
        const sp2 = inst(DUKEMON, 1) // BP9000
        sp1.isRested = true
        sp2.isRested = true
        const attacker = inst(VANILLA, 1)
        s.players.p1.field.grandwalkers.push(gw)
        s.players.p1.field.spirits.push(sp1, sp2, attacker)
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        // 1回目: sp1 → BP10000＆回復
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP02-e1" }) === null, "神技1回目(sp1)")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp1.instanceId }) === null, "sp1選択")
        resolveAll(s)
        assert(!sp1.isRested, "1回目はsp1が回復すること")
        // sp1 を再度疲労させ、もう一度 sp1 に神技 → 同一対象はターン1回なので回復しない
        sp1.isRested = true
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP02-e1" }) === null, "神技2回目(sp1再)")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp1.instanceId }) === null, "sp1再選択")
        resolveAll(s)
        assert(sp1.isRested, "同じ対象(sp1)は同じターンに2回目は回復しないこと")
        // 3回目: 別対象 sp2 → 回復する
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP02-e1" }) === null, "神技3回目(sp2)")
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp2.instanceId }) === null, "sp2選択")
        resolveAll(s)
        assert(!sp2.isRested, "別の対象(sp2)は同じターンでも回復すること")
    }

    // 7b: 【神域】Lv2 セントガルゴモンが相手によってフィールドを離れるとき、コア3個をそのスピリットに置いて回復状態で残る
    {
        const s = createGame()
        const saintCard = getCard(VANILLA)
        const origName = saintCard.name
        saintCard.name = "セントガルゴモン"
        try {
            const gw = inst(JENRYA, 5) // Lv2
            const saint = inst(VANILLA, 1) // BP1000
            saint.isRested = true
            s.players.p1.field.grandwalkers.push(gw)
            s.players.p1.field.spirits.push(saint)
            s.players.p2.hand = [FLAME_TEMP]
            s.players.p2.reserve = 6
            s.turnPlayer = "p2"
            assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がフレイムテンペスト使用")
            resolveAll(s)
            assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === saint.instanceId), "セントガルゴモンがフィールドに残ること")
            assert(!saint.isRested, "回復状態で残ること")
            assert(saint.cores === 4, `李 健良のコア3個がセントガルゴモンに置かれていること (actual=${saint.cores})`)
            assert(gw.cores === 2, `李 健良のコアが3減っていること (actual=${gw.cores})`)
        } finally {
            saintCard.name = origName
        }
    }
}

// ============================================================
// 8. CB07-CP03 牧野 留姫（FCB07-16）
// ============================================================
function testRuki() {
    // 8a: 【神技：2】BP+3000し、BP10000以上の間、Lv2/Lv3の相手スピリットからブロックされない（Lv1ならブロック可）
    {
        const s = createGame()
        const gw = inst(RUKI, 4)
        const duke = inst(DUKEMON, 1) // BP9000 -> +3000 = 12000
        const oppLv2 = inst(GROWMON, 3) // Lv2
        const oppLv1 = inst(VANILLA, 1) // Lv1
        s.players.p1.field.grandwalkers.push(gw)
        s.players.p1.field.spirits.push(duke)
        s.players.p2.field.spirits.push(oppLv2, oppLv1)
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: duke.instanceId }) === null, "デュークモンアタック")
        resolveAll(s)
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP03-e1" }) === null, "牧野 留姫の神技起動")
        resolveAll(s)
        assert(effectiveBp(s, "p1", duke) === 12000, "BP+3000で12000になること")
        assert(canBlock(s, "p2", oppLv2, "p1", duke) !== null, "BP10000以上の間、Lv2の相手スピリットからブロックされないこと")
        assert(canBlock(s, "p2", oppLv1, "p1", duke) === null, "Lv1の相手スピリットからはブロックできること")
    }

    // 8b: 【神域】Lv2 お互いのアタックステップフラッシュ：コア2個をサクヤモンに置くことで、相手のLv1スピリット1体をデッキ下へ
    {
        const s = createGame()
        const gw = inst(RUKI, 5) // Lv2
        const sakuya = inst(SAKUYAMON, 1)
        const oppLv1 = inst(VANILLA, 1)
        const oppLv2 = inst(GROWMON, 3) // Lv2
        s.players.p1.field.grandwalkers.push(gw)
        s.players.p1.field.spirits.push(sakuya)
        s.players.p2.field.spirits.push(oppLv1, oppLv2)
        toAttackPhase(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: sakuya.instanceId }) === null, "サクヤモンアタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "CB07-CP03-e2" }) === null, "牧野 留姫の神域起動")
        resolveAll(s)
        assert(gw.cores === 3, "牧野 留姫からコア2個移動")
        assert(sakuya.cores === 3, "サクヤモンにコア2個置かれること")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLv1.instanceId), "Lv1相手スピリットが場から離れていること")
        assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "Lv1相手スピリットがデッキ下に戻っていること")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppLv2.instanceId), "Lv2相手スピリットは残ること")
    }
}

testMaildramon()
testMakuramon()
testCaturamon()
testDigignome()
testRedCard()
testTakato()
testJenrya()
testRuki()
console.log("✅ part2099（CB07-u04 8枚）すべて通過")
