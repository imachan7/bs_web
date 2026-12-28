// smoke パート2149（BSC35 部品2つ F3435-19・21 ＋ F3435-20 ＋ BSC35-A018・A019・X02 全エントリ）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { hasTimedUnblockable, judgePayShared } from "../../shared/rules"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { kourinCheck } from "../../shared/rules/kourin"

const A018 = "BSC35-A018" // アイカツ！システム（黄・ネクサス・コスト4・星麗付与・F3435-19）
const A019 = "BSC35-A019" // アイドル活動！オンパレード！ver.（黄・マジック・コスト4・星麗付与・F3435-20）
const X02 = "BSC35-X02" // ［スターフェス］リゼ・クロムウェル（黄・スピリット・コスト6・星麗/詩姫/衣装・F3435-21）
const DIVA_PAY = "BSC23-X05" // 詩姫スピリット・Lv2-3アタック時「このスピリットの[ソウルコア]を自分のトラッシュに置くことで」手札の詩姫無償召喚
const DIVA_NEGATE = "BSC23-CP02" // 七代目最可愛将 孫市（詩姫・Lv3相手ターンmagicNegate: self soulCore->trash）
const DIVA_KOURIN = "BSC31-CP04" // 駆け抜ける八咫烏の煌き 孫市（詩姫・《煌臨：詩姫》・Q12433確認用）
const COSTUME_SP = "BSC31-007" // 衣装を持つ詩姫スピリット
const OPP_ATK_BURST = "BSC30-X04" // 【Sバースト：相手のスピリット/アルティメットのアタック後】
const VANILLA = "BS01-002" // ロクケラトプス（赤・非星麗・非衣装・非詩姫）
const WHITE_MAGIC = "BS01-144" // サイレントウォール（フラッシュマジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(A018).name === "アイカツ！システム" && getCard(A018).type === "nexus", "A018はアイカツ！システム")
    assert(getCard(A019).name === "アイドル活動！オンパレード！ver." && getCard(A019).type === "magic", "A019はアイドル活動！オンパレード！ver.")
    assert(getCard(X02).name === "［スターフェス］リゼ・クロムウェル" && getCard(X02).family.includes("詩姫") && getCard(X02).family.includes("星麗"), "X02は星麗/詩姫")
    assert(getCard(DIVA_PAY).family.includes("詩姫"), "DIVA_PAYは詩姫")
    assert(getCard(DIVA_NEGATE).family.includes("詩姫"), "DIVA_NEGATEは詩姫")
    assert(getCard(DIVA_KOURIN).family.includes("詩姫"), "DIVA_KOURINは詩姫")
    assert(getCard(COSTUME_SP).family.includes("衣装"), "COSTUME_SPは衣装")
    assert(!getCard(VANILLA).family.includes("星麗") && !getCard(VANILLA).family.includes("詩姫"), "VANILLAは非星麗・非詩姫")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

console.log("=== 1. BSC35-A018-e1 / BSC35-A019-e1: フィールド外でも系統：「星麗」を持つ（Q23692） ===")
{
    const s = game("a018-e1")
    assert(cardHasFamily(s, "p1", getCard(A018), "星麗"), "A018はカード状態で系統：「星麗」を持つ")
    assert(cardHasFamily(s, "p1", getCard(A019), "星麗"), "A019はカード状態で系統：「星麗」を持つ")
}

console.log("=== 2. BSC35-A018-e2 ＆ F3435-19: 衣装3枚→手元→星麗スピリットがただちにアタック・ブロックされない・アタック後バースト発動 ===")
{
    const s = game("a018-e2-ok")
    putNexus(s, "p1", A018, 0)
    const star = putSpirit(s, "p1", X02, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [COSTUME_SP, COSTUME_SP, COSTUME_SP]
    placeBurst(s, "p2", OPP_ATK_BURST)

    const err = handleAction(s, "p1", { type: "nextPhase" })
    assert(err === null, `アタックステップ開始が成功すること: ${err}`)
    assert(s.phase === "attack", "アタックステップに入っていること")
    assert(s.players.p1.tegamoto.length === 3, `衣装3枚が手元に置かれること（実測 ${s.players.p1.tegamoto.length}）`)
    assert(s.players.p1.hand.length === 0, "手札の衣装3枚が消費されること")
    assert(s.battle !== null && s.battle.attackerInstanceId === star.instanceId, "星麗スピリットでバトルが開始していること")
    assert(star.isRested, "強制アタックでも疲労すること")
    assert(s.players.p2.burst === null && s.players.p2.field.spirits.some((sp) => sp.cardId === OPP_ATK_BURST), "相手のアタック後バーストが普段どおり発動すること")
    assert(hasTimedUnblockable(s, star), "そのバトルの間ブロックされないこと")
}

console.log("=== 3. BSC35-A018-e2 否定系: 衣装2枚のみ(Q23693)・疲労スピリット不可(Q23694)・非星麗のみ不可・任意辞退 ===")
{
    // Q23693: 衣装が2枚しかないときは発揮できない
    const s1 = game("a018-e2-short")
    putNexus(s1, "p1", A018, 0)
    const star1 = putSpirit(s1, "p1", X02, 1)
    s1.players.p1.hand = [COSTUME_SP, COSTUME_SP, VANILLA]
    handleAction(s1, "p1", { type: "nextPhase" })
    assert(s1.players.p1.tegamoto.length === 0, "衣装2枚のみでは手元に置かれないこと（Q23693）")
    assert(s1.battle === null && !star1.isRested, "アタックも起きないこと")

    // Q23694: 疲労状態の星麗スピリットはアタックさせられない
    const s2 = game("a018-e2-rested")
    putNexus(s2, "p1", A018, 0)
    const star2 = putSpirit(s2, "p1", X02, 1)
    star2.isRested = true
    s2.players.p1.hand = [COSTUME_SP, COSTUME_SP, COSTUME_SP]
    handleAction(s2, "p1", { type: "nextPhase" })
    assert(s2.players.p1.tegamoto.length === 3, "衣装3枚は手元に置かれること")
    assert(s2.battle === null, "疲労状態の星麗スピリットはアタックできないこと（Q23694）")

    // 非星麗スピリットしかいない場合はアタックさせられない
    const s3 = game("a018-e2-nonstar")
    putNexus(s3, "p1", A018, 0)
    const nonStar = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [COSTUME_SP, COSTUME_SP, COSTUME_SP]
    handleAction(s3, "p1", { type: "nextPhase" })
    assert(s3.battle === null && !nonStar.isRested, "非星麗スピリットは強制アタックの対象にならないこと")

    // 対話モードで任意を断る
    const s4 = game("a018-e2-decline", true)
    putNexus(s4, "p1", A018, 0)
    const star4 = putSpirit(s4, "p1", X02, 1)
    s4.players.p1.hand = [COSTUME_SP, COSTUME_SP, COSTUME_SP]
    handleAction(s4, "p1", { type: "nextPhase" })
    assert(s4.pendingChoice !== null, "任意確認が立つこと")
    const dErr = handleAction(s4, "p1", { type: "resolveChoice" })
    assert(dErr === null, `任意辞退が成功すること: ${dErr}`)
    assert(s4.players.p1.tegamoto.length === 0 && s4.battle === null && !star4.isRested, "断った場合は手元にも置かずアタックもしないこと")
}

console.log("=== 4. BSC35-A018-e3: Lv2自分のエンドステップに手元の衣装2枚を手札に戻せる（正常系・Lv1・1枚のみ・辞退） ===")
{
    const s1 = game("a018-e3-ok")
    s1.phase = "attack"
    putNexus(s1, "p1", A018, 1) // Lv2
    s1.players.p1.tegamoto = [COSTUME_SP, COSTUME_SP, VANILLA]
    handleAction(s1, "p1", { type: "endTurn" })
    assert(s1.players.p1.hand.filter((id) => id === COSTUME_SP).length === 2, "Lv2エンドステップで衣装2枚が手札に戻ること")
    assert(s1.players.p1.tegamoto.length === 1 && s1.players.p1.tegamoto[0] === VANILLA, "非衣装は手元に残ること")

    const s2 = game("a018-e3-lv1")
    s2.phase = "attack"
    putNexus(s2, "p1", A018, 0) // Lv1
    s2.players.p1.tegamoto = [COSTUME_SP, COSTUME_SP]
    handleAction(s2, "p1", { type: "endTurn" })
    assert(s2.players.p1.tegamoto.length === 2, "Lv1ではエンドステップ効果が発揮しないこと")

    const s3 = game("a018-e3-short")
    s3.phase = "attack"
    putNexus(s3, "p1", A018, 1) // Lv2
    s3.players.p1.tegamoto = [COSTUME_SP, VANILLA]
    handleAction(s3, "p1", { type: "endTurn" })
    assert(s3.players.p1.tegamoto.length === 2, "手元に衣装が1枚しか無ければ戻せないこと")

    const s4 = game("a018-e3-decline", true)
    s4.phase = "attack"
    putNexus(s4, "p1", A018, 1) // Lv2
    s4.players.p1.tegamoto = [COSTUME_SP, COSTUME_SP]
    handleAction(s4, "p1", { type: "endTurn" })
    assert(s4.pendingChoice !== null, "エンドステップ任意確認が立つこと")
    handleAction(s4, "p1", { type: "resolveChoice" })
    assert(s4.players.p1.tegamoto.length === 2 && s4.players.p1.hand.length === 0, "断れば手札に戻らないこと")
}

console.log("=== 5. BSC35-A019-e2 ＆ F3435-20: CardPick.nameNotContains で「アイドル活動！」を除いた星麗2枚を手札へ ===")
{
    // 正常系: オープン4枚中に「アイドル活動！」を含む星麗(A019)が2枚と、含まない星麗(A018・X02)が2枚
    const s1 = game("a019-e2-ok")
    s1.players.p1.hand = [A019]
    s1.players.p1.deck = [A019, A018, A019, X02, VANILLA]
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err1 === null, `A019メイン使用が成功すること: ${err1}`)
    assert(s1.players.p1.hand.length === 2 && s1.players.p1.hand.includes(A018) && s1.players.p1.hand.includes(X02), "「アイドル活動！」を含まない星麗2枚だけ手札に加わること")
    assert(!s1.players.p1.hand.includes(A019), "「アイドル活動！」を含むA019は加わらないこと")
    assert(s1.players.p1.deck.length === 3 && s1.players.p1.deck.slice(-2).every((id) => id === A019), "残ったA019 2枚がデッキ下に戻ること")

    // 否定系: 条件に合わないカード（「アイドル活動！」を含む星麗と非星麗）しか無い場面
    const s2 = game("a019-e2-none")
    s2.players.p1.hand = [A019]
    s2.players.p1.deck = [A019, A019, VANILLA, VANILLA, VANILLA]
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err2 === null, `A019メイン使用（該当なし）が成功すること: ${err2}`)
    assert(s2.players.p1.hand.length === 0, "「アイドル活動！」を含む星麗しか無ければ1枚も手札に加わらないこと")
    assert(s2.players.p1.deck.length === 5, "4枚ともデッキ下に戻ること")
}

console.log("=== 6. BSC35-A019-e3: フラッシュで星麗スピリットすべてBP+2000（非星麗は変化なし） ===")
{
    const s = game("a019-e3")
    const star = putSpirit(s, "p1", X02, 1) // Lv1 BP5000
    const nonStar = putSpirit(s, "p1", VANILLA, 1) // Lv1 BP1000
    s.players.p1.hand = [A019]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `A019フラッシュ使用が成功すること: ${err}`)
    assert(effectiveBp(s, "p1", star) === 7000, `星麗スピリットがBP+2000されること（実測 ${effectiveBp(s, "p1", star)}）`)
    assert(effectiveBp(s, "p1", nonStar) === 1000, `非星麗スピリットはBP変化しないこと（実測 ${effectiveBp(s, "p1", nonStar)}）`)
}

console.log("=== 7. BSC35-X02-e1/e2/e3: アタックステップ中のバウンス耐性・コア0個にならない耐性（正常系・否定系） ===")
{
    const s = game("x02-e123")
    s.phase = "attack"
    const x02 = putSpirit(s, "p1", X02, 1) // ソウルコア無し
    const withSc = putSpirit(s, "p1", VANILLA, 1)
    putSoulCoreOn(s, "p1", withSc)
    const noSc = putSpirit(s, "p1", VANILLA, 1)

    // 手札バウンス耐性
    resolveAction(s, "p2", null, { type: "return", to: "hand", all: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === x02.instanceId), "アタックステップ中、X02自身は相手の効果で手札に戻らない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === withSc.instanceId), "ソウルコアが置かれた自分のスピリットも手札に戻らない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === noSc.instanceId), "ソウルコア無しの他スピリットは手札に戻る")

    // デッキバウンス耐性
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", all: true })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === x02.instanceId), "X02自身は相手の効果でデッキに戻らない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === withSc.instanceId), "ソウルコア持ちスピリットもデッキに戻らない")

    // コア0個にならない（相手の効果でコア除去しても1個残る）
    const noSc2 = putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], count: 2, to: "reserve", target: "all" })
    assert(x02.cores === 1, `X02自身は相手の効果でコア0個にならないこと（実測 ${x02.cores}）`)
    assert(withSc.cores === 1, `ソウルコア持ちスピリットもコア0個にならないこと（実測 ${withSc.cores}）`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === noSc2.instanceId), "ソウルコア無しの他スピリットはコア0個で消滅すること")

    // 否定系: メインステップでは耐性なし
    s.phase = "main"
    resolveAction(s, "p2", null, { type: "return", to: "hand", all: true })
    assert(s.players.p1.field.spirits.length === 0, "メインステップではX02自身もソウルコア持ちもバウンス耐性なし")
}

console.log("=== 8. BSC35-X02-e4 ＆ F3435-21: 詩姫の「このスピリットの[ソウルコア]をトラッシュに置く」を1コスト支払いに変更 ===")
{
    // 8a. pay経路（非対話）: ソウルコア無しでもリザーブ1で支払って発揮できる＋shared judgePayShared一致
    const s1 = game("x02-e4-pay-auto")
    s1.phase = "attack"
    putSpirit(s1, "p1", X02, 2) // Lv2
    const diva = putSpirit(s1, "p1", DIVA_PAY, 2) // Lv2・ソウルコア無し
    s1.players.p1.soulCore = { zone: "trash" }
    s1.players.p1.hand = [COSTUME_SP]
    putSpirit(s1, "p2", VANILLA, 1) // バウンス先
    const payAct = getCard(DIVA_PAY).effects.find((e) => e.id === "BSC23-X05-e2")
    if (!payAct || payAct.kind !== "triggered" || payAct.action.type !== "sequence") throw new Error("DIVA_PAY-e2 not found")
    const innerPay = payAct.action.actions[2]
    if (!innerPay || innerPay.type !== "pay") throw new Error("DIVA_PAY-e2 pay not found")
    assert(judgePayShared(s1, "p1", diva, innerPay, ["yellow"], "spirit").reason === null, "sharedのjudgePaySharedも書き換えで支払可能と判定すること")

    const beforeRes = s1.players.p1.reserve
    const err1 = handleAction(s1, "p1", { type: "attack", instanceId: diva.instanceId })
    assert(err1 === null, `DIVA_PAYアタックが成功すること: ${err1}`)
    assert(s1.players.p1.reserve === beforeRes - 1, `1コスト支払いでリザーブが1減ること（${beforeRes} -> ${s1.players.p1.reserve}）`)
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === COSTUME_SP), "書き換え支払いにより手札の詩姫が無償召喚されること")

    // 8a-2. リザーブが空なら、フィールドのコアから1コスト支払う（コストはフィールドとリザーブのどちらからでも払える）
    {
        const s3 = game("x02-e4-pay-field")
        s3.phase = "attack"
        putSpirit(s3, "p1", X02, 2)
        const diva3 = putSpirit(s3, "p1", DIVA_PAY, 2)
        const bank = putSpirit(s3, "p1", VANILLA, 3)
        s3.players.p1.hand = [COSTUME_SP]
        s3.players.p1.reserve = 0
        s3.players.p1.soulCore = null
        const fieldCores = (): number => s3.players.p1.field.spirits.reduce((n, sp) => n + sp.cores, 0)
        const before = fieldCores()
        const trashBefore = s3.players.p1.trashCores
        assert(handleAction(s3, "p1", { type: "attack", instanceId: diva3.instanceId }) === null, "リザーブが空でもアタックできること")
        assert(s3.players.p1.trashCores === trashBefore + 1, `フィールドのコア1個がコストとしてトラッシュに置かれること（場 ${before} -> ${fieldCores()}・トラッシュ ${trashBefore} -> ${s3.players.p1.trashCores}・${bank.cores}）`)
    }

    // 8b. pay経路（対話モード）: ソウルコアが乗っていてリザーブもあるとき、持ち主が「1コスト支払う」を選べる
    const s2 = game("x02-e4-pay-interactive", true)
    s2.phase = "attack"
    putSpirit(s2, "p1", X02, 2) // Lv2
    const diva2 = putSpirit(s2, "p1", DIVA_PAY, 2) // Lv2・ソウルコア有り
    putSoulCoreOn(s2, "p1", diva2)
    s2.players.p1.hand = [COSTUME_SP]
    putSpirit(s2, "p2", VANILLA, 1)
    const beforeRes2 = s2.players.p1.reserve
    handleAction(s2, "p1", { type: "attack", instanceId: diva2.instanceId })
    // 任意確認 → 支払い方法選択
    assert(s2.pendingChoice !== null, "任意確認が立つこと")
    const firstOpt = s2.pendingChoice?.options?.[0]
    if (firstOpt === undefined) throw new Error("confirm option missing")
    handleAction(s2, "p1", { type: "resolveChoice", option: firstOpt })
    assert(s2.pendingChoice !== null && (s2.pendingChoice.options?.includes("1コスト支払う") ?? false), `支払い方法の選択が出ること: ${JSON.stringify(s2.pendingChoice?.options)}`)
    const chooseErr = handleAction(s2, "p1", { type: "resolveChoice", option: "1コスト支払う" })
    assert(chooseErr === null, `「1コスト支払う」選択が成功すること: ${chooseErr}`)
    // 召喚時の置くコア数選択などがあれば解決
    while (s2.pendingChoice !== null) {
        const pc = s2.pendingChoice
        const opt = pc.options?.[0]
        const cand = pc.candidates[0]
        if (opt !== undefined) {
            handleAction(s2, pc.pid, { type: "resolveChoice", option: opt })
        } else if (cand !== undefined) {
            handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: cand })
        } else {
            break
        }
    }
    assert(s2.players.p1.soulCore?.zone === "instance" && s2.players.p1.soulCore.instanceId === diva2.instanceId, "ソウルコアはスピリット上に残ること")
    assert(s2.players.p1.reserve <= beforeRes2 - 1, "リザーブから1コスト以上（召喚維持コア含む）消費されること")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === COSTUME_SP), "手札の詩姫が無償召喚されること")

    // 8c. magicNegate経路（BSC23-CP02）: 相手アタックステップ中、ソウルコア無しでも1コスト支払いで相手マジック無効
    const s3 = game("x02-e4-magic-negate")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    putSpirit(s3, "p1", X02, 2) // Lv2
    putSpirit(s3, "p1", DIVA_NEGATE, 3) // Lv3・ソウルコア無し
    const p2Atk = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p2.hand = [WHITE_MAGIC]
    handleAction(s3, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    handleAction(s3, "p1", { type: "pass" }) // 攻撃側フラッシュへ
    const p1ResBefore = s3.players.p1.reserve
    const mErr = handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(mErr === null, `相手マジック使用が処理されること: ${mErr}`)
    assert(s3.players.p1.reserve === p1ResBefore - 1, `magicNegateも1コスト支払いで発動すること（${p1ResBefore} -> ${s3.players.p1.reserve}）`)
    assert(s3.log.some((l) => l.includes("無効")), "マジックが無効になったログが残ること")
}

console.log("=== 9. BSC35-X02-e4 否定系: Lv1・アタックステップ外・非詩姫・《煌臨》は変更不可（Q12433） ===")
{
    const payAct = getCard(DIVA_PAY).effects.find((e) => e.id === "BSC23-X05-e2")
    if (!payAct || payAct.kind !== "triggered" || payAct.action.type !== "sequence") throw new Error("DIVA_PAY-e2 not found")
    const innerPay = payAct.action.actions[2]
    if (!innerPay || innerPay.type !== "pay") throw new Error("DIVA_PAY-e2 pay not found")

    // Lv1 の X02 では不可
    const sLv1 = game("x02-e4-lv1")
    sLv1.phase = "attack"
    putSpirit(sLv1, "p1", X02, 1) // Lv1
    const divaLv1 = putSpirit(sLv1, "p1", DIVA_PAY, 2)
    sLv1.players.p1.soulCore = { zone: "trash" }
    sLv1.players.p1.hand = [COSTUME_SP]
    assert(judgePayShared(sLv1, "p1", divaLv1, innerPay, ["yellow"], "spirit").reason !== null, "X02がLv1のときは書き換え不可")

    // メインステップ（アタックステップ外）では不可
    const sMain = game("x02-e4-main")
    sMain.phase = "main"
    putSpirit(sMain, "p1", X02, 2) // Lv2
    const divaMain = putSpirit(sMain, "p1", DIVA_PAY, 2)
    sMain.players.p1.soulCore = { zone: "trash" }
    sMain.players.p1.hand = [COSTUME_SP]
    assert(judgePayShared(sMain, "p1", divaMain, innerPay, ["yellow"], "spirit").reason !== null, "アタックステップ外では書き換え不可")

    // 非詩姫スピリットでは不可
    const sNonDiva = game("x02-e4-nondiva")
    sNonDiva.phase = "attack"
    putSpirit(sNonDiva, "p1", X02, 2) // Lv2
    const nonDiva = putSpirit(sNonDiva, "p1", VANILLA, 2)
    sNonDiva.players.p1.soulCore = { zone: "trash" }
    sNonDiva.players.p1.hand = [COSTUME_SP]
    assert(judgePayShared(sNonDiva, "p1", nonDiva, innerPay, ["red"], "spirit").reason !== null, "非詩姫スピリットには書き換え不可")

    // Q12433: 《煌臨》は「自分のスピリットの[ソウルコア]をトラッシュに置く」効果のため変更できない
    const sKourin = game("x02-e4-kourin")
    sKourin.phase = "attack"
    const x02k = putSpirit(sKourin, "p1", X02, 2) // Lv2（詩姫）
    const atkK = putSpirit(sKourin, "p1", VANILLA, 1)
    sKourin.players.p1.hand = [DIVA_KOURIN]
    handleAction(sKourin, "p1", { type: "attack", instanceId: atkK.instanceId })
    handleAction(sKourin, "p2", { type: "pass" }) // p1フラッシュタイミングを開く
    // 対照: ソウルコアが場にあれば煌臨できる
    putSoulCoreOn(sKourin, "p1", x02k)
    const kourinOk = kourinCheck(sKourin, "p1", 0)
    assert(typeof kourinOk !== "string", `対照：ソウルコア有りなら《煌臨》可能であること: ${typeof kourinOk === "string" ? kourinOk : "ok"}`)
    // ソウルコアがトラッシュにあるとリザーブ10でも不可
    sKourin.players.p1.soulCore = { zone: "trash" }
    const kourinRes = kourinCheck(sKourin, "p1", 0)
    assert(typeof kourinRes === "string", `《煌臨》はソウルコア無しでは1コスト支払いに変更できないこと（Q12433）: ${typeof kourinRes === "string" ? kourinRes : "unexpected ok"}`)
}

summary()
