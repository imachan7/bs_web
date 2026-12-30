// smoke パート2333（G7-3 効果でフラッシュ効果を使うときの代価・CB10-009-1 バースト条件無視・フラッシュ全禁止の入れ替え召喚）
import { assert, getCard, handleAction, putOnField } from "./helpers"
import type { GameState } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { placeDetachedMagicOnField } from "../../server/src/logic/zones/fieldMagic"
import { ACCEL, CHANGE, DRAW, KARAKA, KOURIN, SWAP_SUMMON, VAN, game } from "./flashActions"

const KABUTO = "CB09-X01" // 仮面ライダーカブト ハイパーフォーム（Lv2 ハイパークロックアップ：相手フラッシュ使用に3コスト）
const GATACK = "CB10-009" // 仮面ライダーガタック ハイパーフォーム（セット中ハイパーフォームアタックでバースト条件無視）
const KABUTO2 = "CB10-011" // 仮面ライダーカブト ハイパーフォーム ［2］（煌臨中アタック時：追加ターン）
const KABUTERI = "CB11-009" // カブテリモン ［2］（Lv2【超進化】→ アトラーカブテリモン：相手フラッシュ使用に1体疲労）
const ATLUR = "CB02-X04" // アトラーカブテリモン
const OBTHE = "BS31-100" // 式鬼神オブザデッド（フラッシュ：トラッシュの呪鬼/霊獣をコストを支払って召喚）
const HADES = "BS01-031" // デス・ハーデス（呪鬼・コスト3）
const SANDAN = "BS15-080" // 光速三段突（バースト：相手スピリットアタック後 → thenPay:"flash"）
const SCISSORS = "CB10-054" // 仮面ライダーシザース（Lv1･2 重装甲：赤/青、Lv2 自分の手札は相手の効果を受けない）
const SAKI = "BS11-X05" // マジカルスター咲！（Lv2 自分のコスト支払いマジック使用時、手札/手元から無償マジック使用）
const LIFE_MAGIC = "BS41-091" // ライフ3以上減少時に無償使用できるフラッシュマジック
const MILL_MAGIC = "BS41-092" // 相手のデッキ破棄効果発揮前に使用できるフラッシュマジック
const ROPE = "BS35-094" // マジックロープ（相手のアタックステップ開始時に使用できるフラッシュマジック）
const KING_TAUROS = "BSC22-X03" // キングタウロス大公（Lv2 アタック時ソウルコアをリザーブに置いて相手フラッシュ全禁止）
const FIELD_MAGIC_HOST = "BS48-056" // 神華の妖精女王マリーゴールド（フィールドマジック効果発揮）
const FIELD_MAGIC_CARD = "BS01-117" // フラッシュありマジック（invokeFieldMagicEffect / godatsu / moveCards / revealAction 用）
const TEGAMOTO_BRAVE = "BS29-062" // 手元マジックのフラッシュ直接発揮

// p1 の CB09-X01 (Lv2) がアタックして p2 のフラッシュタイミングにする
function kabutoAttack(seed: string, p2Reserve: number, interactive = false): GameState {
    const s = game(seed)
    s.interactiveTargets = interactive
    const k = putOnField(s, "p1", KABUTO, 3)
    s.players.p2.reserve = p2Reserve
    s.players.p2.soulCore = { zone: "trash" }
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: k.instanceId }) === null, "CB09-X01 アタック")
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "p2 のフラッシュ")
    return s
}

console.log("=== 1. Q13786：代価を払って使ったマジック中の『コストを支払って召喚』には代価が掛からない ===")
{
    const s = kabutoAttack("q13786", 10)
    s.players.p2.hand = [OBTHE] // コスト3
    s.players.p2.trashCards = [HADES] // コスト3（呪鬼）
    const before = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "式鬼神オブザデッド使用")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === HADES), "デス・ハーデスを召喚した")
    // マジック3 + 税3 + 召喚3 + 維持コア1 = 10（召喚にさらに+3税は掛からない）
    assert(before - s.players.p2.reserve === 10, `消費コア=${before - s.players.p2.reserve}（期待10：魔3+税3+召3+維持1）`)
}

console.log("=== 2. Q13789 / Q13986：バースト thenPay='flash' にも代価が掛かり、払えなければ発揮できない ===")
{
    // 2a. 3コスト税：払える（コスト6+税3=9）→ フラッシュ発揮（相手スピリットがデッキ下へ）
    const sPay = game("burst-pay")
    const k = putOnField(sPay, "p1", KABUTO, 3)
    const foe = putOnField(sPay, "p1", VAN, 1)
    sPay.players.p2.burst = SANDAN
    sPay.players.p2.reserve = 9
    sPay.players.p2.soulCore = { zone: "trash" }
    assert(handleAction(sPay, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sPay, "p1", { type: "attack", instanceId: k.instanceId }) === null, "アタック")
    assert(sPay.players.p2.burst === null, "バースト発動")
    assert(sPay.players.p2.reserve === 0, `税3+コスト6でリザーブ0（実=${sPay.players.p2.reserve}）`)
    assert(!sPay.players.p1.field.spirits.some((sp) => sp.instanceId === foe.instanceId) || sPay.players.p1.field.spirits.length === 1, "フラッシュ効果で1体デッキ下へ")

    // 2b. 3コスト税：払えない（リザーブ6＝コスト6のみ、税3が足りない）→ フラッシュ不発
    const sCant = game("burst-cant")
    const k2 = putOnField(sCant, "p1", KABUTO, 3)
    putOnField(sCant, "p1", VAN, 1)
    sCant.players.p2.burst = SANDAN
    sCant.players.p2.reserve = 6
    sCant.players.p2.soulCore = { zone: "trash" }
    assert(handleAction(sCant, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sCant, "p1", { type: "attack", instanceId: k2.instanceId }) === null, "アタック")
    assert(sCant.players.p2.burst === null, "バースト効果自体は発動")
    assert(sCant.players.p1.field.spirits.length === 2, "税が払えずフラッシュ不発（相手スピリット2体とも残る）")
    assert(sCant.players.p2.reserve === 6, "フラッシュ不発なのでコスト6も減らない")

    // 2c. 対話モードで税を断る → フラッシュ不発
    const sDecl = game("burst-decline")
    sDecl.interactiveTargets = true
    const k3 = putOnField(sDecl, "p1", KABUTO, 3)
    putOnField(sDecl, "p1", VAN, 1)
    sDecl.players.p2.burst = SANDAN
    sDecl.players.p2.reserve = 9
    sDecl.players.p2.soulCore = { zone: "trash" }
    assert(handleAction(sDecl, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sDecl, "p1", { type: "attack", instanceId: k3.instanceId }) === null, "アタック")
    assert(sDecl.pendingChoice?.kind === "option", "バースト発動確認")
    assert(handleAction(sDecl, "p2", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    assert(sDecl.pendingChoice?.kind === "option", "thenPay 確認")
    assert(handleAction(sDecl, "p2", { type: "resolveChoice", option: sDecl.pendingChoice!.options![0]! }) === null, "支払うを選ぶ")
    assert(sDecl.pendingChoice?.flashTax !== undefined, "フラッシュ代価の確認が出る")
    assert(handleAction(sDecl, "p2", { type: "resolveChoice" }) === null, "代価を断る")
    assert(sDecl.players.p1.field.spirits.length === 2, "断ったのでフラッシュ不発")
    assert(sDecl.players.p2.reserve === 9, "コアは減らない")

    // 2d. Q13986：1体疲労税（CB11-009 → CB02-X04）で回復スピリット0体ならバースト thenPay='flash' 不可
    const sEx = game("burst-exhaust")
    const kabu = putOnField(sEx, "p1", KABUTERI, 4)
    const p2a = putOnField(sEx, "p2", VAN, 1)
    const p2b = putOnField(sEx, "p2", VAN, 1)
    sEx.players.p1.hand = [ATLUR]
    sEx.players.p2.burst = SANDAN
    sEx.players.p2.reserve = 10
    assert(handleAction(sEx, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sEx, "p1", { type: "attack", instanceId: kabu.instanceId }) === null, "超進化アタック")
    assert(p2a.isRested && p2b.isRested, "召喚時で2体とも疲労")
    assert(sEx.players.p1.field.spirits.some((sp) => sp.cardId === ATLUR), "疲労できるスピリットが0体なのでフラッシュ不発でアトラーが残る")
}

console.log("=== 3. Q13787 / Q13788：耐性を持つ手札カード・耐性スピリットでもフラッシュ代価を払う ===")
{
    // Q13788：CB10-054 (Lv2: 自分の手札は相手の効果を受けない、重装甲：赤/青)
    // SANDAN はコスト6(白軽減のみ)＋税3＝合計9。SCISSORS(コア3, Lv1維持1)の余剰2+リザーブ5=7 < 9 なので使えない
    const sNo = kabutoAttack("q13788-cant", 5)
    putOnField(sNo, "p2", SCISSORS, 3) // Lv2
    sNo.players.p2.hand = [SANDAN] // コスト6
    assert(handleAction(sNo, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "手札耐性があっても税3不足なら使えない")
    assert(sNo.players.p2.hand.includes(SANDAN), "手札に残る")

    const sOk = kabutoAttack("q13788-ok", 9)
    const scOk = putOnField(sOk, "p2", SCISSORS, 3)
    sOk.players.p2.hand = [SANDAN]
    assert(handleAction(sOk, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "リザーブ9(白1軽減でコスト5+税3=8)なら使える")
    assert(sOk.players.p2.reserve + scOk.cores === 4, `コスト5+税3で合計8消費（残=${sOk.players.p2.reserve + scOk.cores}）`)

    // Q13787：相手の効果を受けない耐性スピリット上の【覚醒】でも税を払う
    const sSp = kabutoAttack("q13787", 1)
    const aw = putOnField(sSp, "p2", "BS01-013", 1)
    const donor = putOnField(sSp, "p2", VAN, 2) // 移動用コア（余剰1）
    sSp.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "instance", instanceId: aw.instanceId },
        until: "turn",
        content: [{ type: "immune", from: "opponent" }],
    })
    assert(handleAction(sSp, "p2", { type: "awaken", instanceId: aw.instanceId, fromInstanceId: donor.instanceId, count: 1 }) !== null, "相手効果耐性があっても税3不足(リザーブ1+donor余剰1=2)で【覚醒】不可")
    sSp.players.p2.reserve = 3
    assert(handleAction(sSp, "p2", { type: "awaken", instanceId: aw.instanceId, fromInstanceId: donor.instanceId, count: 1 }) === null, "リザーブ3(税3)なら【覚醒】可能")
}

console.log("=== 4. 操作宣言マジックの効果（誘発）から別のマジックをフラッシュ使用 → 2回目も代価を払う ===")
{
    // 4a. 2回目の税3が払える（4+3 + 3 = 10）
    const sOk = kabutoAttack("twice-ok", 10)
    putOnField(sOk, "p2", SAKI, 3) // Lv2: 自分のコスト支払いマジック使用時に手札から無償マジック使用
    sOk.players.p2.hand = [DRAW, DRAW]
    assert(handleAction(sOk, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1枚目宣言")
    assert(sOk.players.p2.hand.filter((id) => id === DRAW).length === 0, "2枚目も無償使用された")
    assert(sOk.players.p2.reserve === 0, `2回分の税(4+3+3=10)が引かれリザーブ0（実=${sOk.players.p2.reserve}）`)

    // 4b. 2回目の税3が払えない（リザーブ6+SAKI上3=合計9。1枚目で7消費→残り2 < 税3）
    const sCant = kabutoAttack("twice-cant", 6)
    putOnField(sCant, "p2", SAKI, 3)
    sCant.players.p2.hand = [DRAW, DRAW]
    assert(handleAction(sCant, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1枚目宣言")
    assert(sCant.players.p2.hand.includes(DRAW), "2枚目は税3が払えず手札に残る")
    assert(sCant.players.p2.reserve === 0, "1枚目分(7)が引かれてリザーブ0")

    // 4c. 対話モードで2回目の税を断る → 2枚目は手札に残る
    const sDecl = kabutoAttack("twice-decline", 10, true)
    putOnField(sDecl, "p2", SAKI, 3)
    sDecl.players.p2.hand = [DRAW, DRAW]
    assert(handleAction(sDecl, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1枚目宣言")
    // 1枚目の税支払い確認 → 払う（option:"支払う" + paySources: []）
    assert(sDecl.pendingChoice?.flashTax !== undefined, "1回目の税確認")
    assert(handleAction(sDecl, "p2", { type: "resolveChoice", option: sDecl.pendingChoice!.options![0]!, paySources: [] }) === null, "1回目税支払い")
    // 1枚目効果解決（BP+1000 対象選択など）や SAKI の誘発を進める
    for (let step = 0; step < 10 && sDecl.pendingChoice && sDecl.pendingChoice.flashTax === undefined; step++) {
        const pc = sDecl.pendingChoice
        if (pc.kind === "target" && pc.candidates.length > 0) {
            assert(handleAction(sDecl, "p2", { type: "resolveChoice", instanceId: pc.candidates[0]! }) === null, "対象選択")
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            assert(handleAction(sDecl, "p2", { type: "resolveChoice", cardIndex: pc.cardIndices[0]! }) === null, "2枚目選択")
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            assert(handleAction(sDecl, "p2", { type: "resolveChoice", option: pc.options[0]! }) === null, "選択肢")
        } else {
            break
        }
    }
    assert(sDecl.pendingChoice?.flashTax !== undefined, `2回目の税確認が出る（pc=${sDecl.pendingChoice?.kind}）`)
    assert(handleAction(sDecl, "p2", { type: "resolveChoice" }) === null, "2回目の税を断る")
    assert(sDecl.players.p2.hand.includes(DRAW), "断った2枚目は手札に残る")
    assert(sDecl.players.p2.reserve === 3, `2回目の税3は引かれない（残=${sDecl.players.p2.reserve}）`)
}

console.log("=== 5. §1b 各効果入口：払える／払えない／対話で断る（元の場所に残る） ===")
{
    // 5a. ライフ減少時の無償マジック（BS41-091 freeMagicOnLifeLoss）
    const setupLifeGuard = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        // CB09-X01 のシンボルを3にして1度にライフ3減少を起こす
        const k = s.players.p1.field.spirits.find((sp) => sp.cardId === KABUTO)!
        s.timedEffects.push({
            ownerPid: "p1",
            target: { kind: "instance", instanceId: k.instanceId },
            until: "battle",
            content: [{ type: "symbolAdd", color: "red", count: 2 }],
        })
        s.players.p2.hand = [LIFE_MAGIC]
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        return s
    }
    const sLgPay = setupLifeGuard("lg-pay", 3, false)
    assert(handleAction(sLgPay, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(!sLgPay.players.p2.hand.includes(LIFE_MAGIC) && sLgPay.players.p2.reserve === 1, "BS41-091：税3を払って使用（ライフ1減の+1でリザーブ1）")
    assert(sLgPay.players.p2.life === 4, "効果によりライフは1しか減らない")

    const sLgCant = setupLifeGuard("lg-cant", 2, false)
    assert(handleAction(sLgCant, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sLgCant.players.p2.hand.includes(LIFE_MAGIC) && sLgCant.players.p2.reserve === 5, "BS41-091：税不足で使えず手札に残る（ライフ3減の+3でリザーブ5）")
    assert(sLgCant.players.p2.life === 2, "そのまま3点減少")

    const sLgDecl = setupLifeGuard("lg-decl", 3, true)
    assert(handleAction(sLgDecl, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sLgDecl.pendingChoice?.kind === "option", "ライフ減少ガード確認")
    assert(handleAction(sLgDecl, "p2", { type: "resolveChoice", option: sLgDecl.pendingChoice!.options![0]! }) === null, "使用を選ぶ")
    assert(sLgDecl.pendingChoice?.flashTax !== undefined, "BS41-091 税確認")
    assert(handleAction(sLgDecl, "p2", { type: "resolveChoice" }) === null, "税を断る")
    assert(sLgDecl.players.p2.hand.includes(LIFE_MAGIC) && sLgDecl.players.p2.reserve === 6, "断ると手札に残る（税3未消費＋ライフ3減でリザーブ6）")

    // 5b. 手元のマジックのフラッシュ直接発揮（fireMagicFlashFromTegamoto）
    const runTegamotoFire = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        const host = putOnField(s, "p2", VAN, 1)
        s.players.p2.tegamoto = [MILL_MAGIC] // コスト2、フラッシュあり
        resolveAction(s, "p2", host, { type: "fireMagicFlashFromTegamoto", cost: 2 })
        return s
    }
    const sTfPay = runTegamotoFire("tf-pay", 3, false)
    assert(sTfPay.players.p2.reserve === 0, "手元直接発揮：税3払って発揮")
    const sTfCant = runTegamotoFire("tf-cant", 1, false)
    assert(sTfCant.players.p2.reserve === 1 && sTfCant.players.p2.tegamoto.includes(MILL_MAGIC), "手元直接発揮：税不足(合計2)で不発・手元に残る")
    const sTfDecl = runTegamotoFire("tf-decl", 3, true)
    if (sTfDecl.pendingChoice?.kind === "option" && sTfDecl.pendingChoice.flashTax === undefined) {
        assert(handleAction(sTfDecl, "p2", { type: "resolveChoice", option: sTfDecl.pendingChoice.options![0]! }) === null, "手元カード選択")
    }
    assert(sTfDecl.pendingChoice?.flashTax !== undefined, "手元直接発揮 税確認")
    assert(handleAction(sTfDecl, "p2", { type: "resolveChoice" }) === null, "断る")
    assert(sTfDecl.players.p2.reserve === 3 && sTfDecl.players.p2.tegamoto.includes(MILL_MAGIC), "断ると手元に残る")

    // 5c. 効果で【チェンジ】（useChangeFree）
    const runChangeFree = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        s.players.p2.hand = [CHANGE]
        resolveAction(s, "p2", null, { type: "useChangeFree", from: "hand", pick: { cardType: "spirit" }, optional: true, swapMode: "effectOnly" })
        return s
    }
    const sChPay = runChangeFree("ch-pay", 3, false)
    assert(sChPay.players.p2.reserve === 0 && !sChPay.players.p2.hand.includes(CHANGE), "効果【チェンジ】：税3払って使用")
    const sChCant = runChangeFree("ch-cant", 2, false)
    assert(sChCant.players.p2.reserve === 2 && sChCant.players.p2.hand.includes(CHANGE), "効果【チェンジ】：税不足で手札に残る")
    const sChDecl = runChangeFree("ch-decl", 3, true)
    if (sChDecl.pendingChoice?.kind === "card") {
        assert(handleAction(sChDecl, "p2", { type: "resolveChoice", cardIndex: 0 }) === null, "チェンジ選択")
    }
    assert(sChDecl.pendingChoice?.flashTax !== undefined, "効果【チェンジ】税確認")
    assert(handleAction(sChDecl, "p2", { type: "resolveChoice" }) === null, "断る")
    assert(sChDecl.players.p2.reserve === 3 && sChDecl.players.p2.hand.includes(CHANGE), "断ると手札に残る")

    // 5d. 効果で【アクセル】（useAccel）
    const runAccelFree = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        s.players.p2.hand = [ACCEL]
        resolveAction(s, "p2", null, { type: "useAccel", from: "handOrField", pay: "free", after: "asPrinted", as: "use" })
        return s
    }
    const sAcPay = runAccelFree("ac-pay", 3, false)
    assert(sAcPay.players.p2.reserve === 0 && !sAcPay.players.p2.hand.includes(ACCEL), "効果【アクセル】：税3払って使用")
    const sAcCant = runAccelFree("ac-cant", 2, false)
    assert(sAcCant.players.p2.reserve === 2 && sAcCant.players.p2.hand.includes(ACCEL), "効果【アクセル】：税不足で手札に残る")
    const sAcDecl = runAccelFree("ac-decl", 3, true)
    if (sAcDecl.pendingChoice?.kind === "card") {
        assert(handleAction(sAcDecl, "p2", { type: "resolveChoice", cardIndex: 0 }) === null, "アクセル選択")
    }
    assert(sAcDecl.pendingChoice?.flashTax !== undefined, "効果【アクセル】税確認")
    assert(handleAction(sAcDecl, "p2", { type: "resolveChoice" }) === null, "断る")
    assert(sAcDecl.players.p2.reserve === 3 && sAcDecl.players.p2.hand.includes(ACCEL), "断ると手札に残る")

    // 5e. 効果で《煌臨》（kourinByEffect）
    const runKourinEff = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        const base = putOnField(s, "p2", VAN, 1)
        s.players.p2.soulCore = { zone: "instance", instanceId: base.instanceId }
        s.players.p2.hand = [KOURIN]
        resolveAction(s, "p2", null, {
            type: "kourinByEffect",
            card: { from: ["hand"], pick: { cardType: "spirit" } },
            target: { choose: { kinds: ["spirit"] } },
            soul: "keep",
            condition: "ignore",
        })
        return { s, base }
    }
    const { s: sKoPay } = runKourinEff("ko-pay", 3, false)
    assert(!sKoPay.players.p2.hand.includes(KOURIN) && sKoPay.players.p2.field.spirits.some((sp) => sp.cardId === KOURIN), `効果《煌臨》：税3払って重ねた (hand=${sKoPay.players.p2.hand.join(",")}, res=${sKoPay.players.p2.reserve}, log=${sKoPay.log.slice(-4).join(" | ")})`)
    const { s: sKoCant } = runKourinEff("ko-cant", 1, false)
    assert(sKoCant.players.p2.reserve === 1 && sKoCant.players.p2.hand.includes(KOURIN), "効果《煌臨》：税不足(合計2)で手札に残る")
    const { s: sKoDecl } = runKourinEff("ko-decl", 3, true)
    while (sKoDecl.pendingChoice && sKoDecl.pendingChoice.flashTax === undefined) {
        if (sKoDecl.pendingChoice.kind === "card") {
            assert(handleAction(sKoDecl, "p2", { type: "resolveChoice", cardIndex: sKoDecl.pendingChoice.cardIndices![0]! }) === null, "煌臨カード選択")
        } else if (sKoDecl.pendingChoice.kind === "target") {
            assert(handleAction(sKoDecl, "p2", { type: "resolveChoice", instanceId: sKoDecl.pendingChoice.candidates[0]! }) === null, "煌臨元選択")
        } else {
            break
        }
    }
    assert(sKoDecl.pendingChoice?.flashTax !== undefined, "効果《煌臨》税確認")
    assert(handleAction(sKoDecl, "p2", { type: "resolveChoice" }) === null, "断る")
    assert(sKoDecl.players.p2.reserve === 3 && sKoDecl.players.p2.hand.includes(KOURIN), "断ると手札に残る")

    // 5f. 【強奪】（godatsu）
    const runGodatsu = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        s.players.p1.hand = [DRAW]
        resolveAction(s, "p2", null, { type: "godatsu" })
        return s
    }
    const sGoPay = runGodatsu("go-pay", 3, false)
    // DRAW はメインとフラッシュ両方あるので、非対話では先頭(メイン)が選ばれる。フラッシュのみのマジック（OBTHE 等）で検証する
    assert(sGoPay.players.p1.trashCards.includes(DRAW), "強奪で破棄はされる")
    const runGodatsuFlash = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        s.players.p1.hand = [MILL_MAGIC] // フラッシュのみ
        resolveAction(s, "p2", null, { type: "godatsu" })
        return s
    }
    const sGfPay = runGodatsuFlash("gf-pay", 3, false)
    assert(sGfPay.players.p2.reserve === 0, "【強奪】フラッシュ効果：税3払って発揮")
    const sGfCant = runGodatsuFlash("gf-cant", 2, false)
    assert(sGfCant.players.p2.reserve === 2, "【強奪】フラッシュ効果：税不足で不発")
    const sGfDecl = runGodatsuFlash("gf-decl", 3, true)
    assert(sGfDecl.pendingChoice?.kind === "card", "強奪カード選択")
    assert(handleAction(sGfDecl, "p2", { type: "resolveChoice", cardIndex: 0 }) === null, "カード破棄")
    assert(sGfDecl.pendingChoice?.kind === "option", "強奪発揮確認")
    assert(handleAction(sGfDecl, "p2", { type: "resolveChoice", option: "フラッシュ効果を発揮する" }) === null, "フラッシュ選択")
    assert(sGfDecl.pendingChoice?.flashTax !== undefined, "強奪 税確認")
    assert(handleAction(sGfDecl, "p2", { type: "resolveChoice" }) === null, "断る")
    assert(sGfDecl.players.p2.reserve === 3, "断るとコア消費なし")

    // 5g. フィールドマジック効果発揮（invokeFieldMagicEffect）
    const runFieldMagic = (seed: string, reserve: number, interactive: boolean) => {
        const s = kabutoAttack(seed, reserve, interactive)
        placeDetachedMagicOnField(s, "p2", MILL_MAGIC)
        resolveAction(s, "p2", null, { type: "invokeFieldMagicEffect", source: "fieldMagic", filter: {} })
        return s
    }
    const sFmPay = runFieldMagic("fm-pay", 3, false)
    assert(sFmPay.players.p2.reserve === 0, "フィールドマジック：税3払って発揮")
    const sFmCant = runFieldMagic("fm-cant", 2, false)
    assert(sFmCant.players.p2.reserve === 2, "フィールドマジック：税不足で不発")
    const sFmDecl = runFieldMagic("fm-decl", 3, true)
    if (sFmDecl.pendingChoice?.kind === "target") {
        assert(handleAction(sFmDecl, "p2", { type: "resolveChoice", instanceId: sFmDecl.pendingChoice.candidates[0]! }) === null, "対象選択")
    }
    assert(sFmDecl.pendingChoice?.flashTax !== undefined, "フィールドマジック 税確認")
    assert(handleAction(sFmDecl, "p2", { type: "resolveChoice" }) === null, "断る")
    assert(sFmDecl.players.p2.reserve === 3, "断るとコア消費なし")

    // 5h. moveCards (dest:"cast", pay:"cost") / revealAction (cast) / millInterrupt (BS41-092) / provocation (BS35-094)
    const sMcPay = kabutoAttack("mc-pay", 5) // MILL_MAGIC コスト2 + 税3 = 5
    sMcPay.players.p2.hand = [MILL_MAGIC]
    resolveAction(sMcPay, "p2", null, { type: "moveCards", from: "hand", dest: "cast", pay: "cost", count: 1 })
    assert(sMcPay.players.p2.reserve === 0 && !sMcPay.players.p2.hand.includes(MILL_MAGIC), "moveCards(cast, pay:cost)：税3+コスト2で使用")

    const sMcCant = kabutoAttack("mc-cant", 4)
    sMcCant.players.p2.hand = [MILL_MAGIC]
    resolveAction(sMcCant, "p2", null, { type: "moveCards", from: "hand", dest: "cast", pay: "cost", count: 1 })
    assert(sMcCant.players.p2.reserve === 4 && sMcCant.players.p2.hand.includes(MILL_MAGIC), "moveCards(cast, pay:cost)：税不足で手札に残る")

    const sMillPay = kabutoAttack("mill-pay", 5) // BS41-092 コスト2 + 税3 = 5
    sMillPay.players.p2.hand = [MILL_MAGIC]
    resolveAction(sMillPay, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(sMillPay.players.p2.reserve === 0 && !sMillPay.players.p2.hand.includes(MILL_MAGIC), "デッキ破棄割り込み(BS41-092)：税3+コスト2で使用")

    const sMillCant = kabutoAttack("mill-cant", 4)
    sMillCant.players.p2.hand = [MILL_MAGIC]
    resolveAction(sMillCant, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
    assert(sMillCant.players.p2.reserve === 4 && sMillCant.players.p2.hand.includes(MILL_MAGIC), "デッキ破棄割り込み(BS41-092)：税不足で手札に残る")

    // プロボケイション型（BS35-094 マジックロープ：相手アタックステップ開始時に使用）
    const runProv = (seed: string, withFreeSpirit: boolean) => {
        const s = game(seed)
        const k = putOnField(s, "p1", VAN, 1)
        const p2sp = putOnField(s, "p2", VAN, 1)
        if (!withFreeSpirit) p2sp.isRested = true
        // アタックステップ開始時に掛かる税（CB11-009 の timedEffect と同じ phaseTurn: attack/own）
        s.timedEffects.push({
            ownerPid: "p1",
            target: { kind: "instance", instanceId: k.instanceId },
            until: "turn",
            whileCondition: { phaseTurn: { phase: "attack", turn: "own" } },
            content: [{ type: "flashUseTax", tax: { type: "exhaustOwnSpirit" } }],
        })
        s.players.p2.hand = [ROPE] // コスト2
        s.players.p2.reserve = 2
        s.players.p2.soulCore = { zone: "trash" }
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        return { s, p2sp }
    }
    const { s: sPrPay, p2sp: prSp } = runProv("prov-pay", true)
    assert(prSp.isRested && !sPrPay.players.p2.hand.includes(ROPE), "プロボケイション(BS35-094)：1体疲労+コスト2で使用")
    const { s: sPrCant } = runProv("prov-cant", false)
    assert(sPrCant.players.p2.reserve === 2 && sPrCant.players.p2.hand.includes(ROPE), "プロボケイション(BS35-094)：疲労できるスピリットが無く手札に残る")
}

console.log("=== 6. CB10-009-1：ハイパーフォームのアタックでバースト条件無視（セット中のみ／別名不可／手札不可／Q13829 アタック時後） ===")
{
    // 6a. セット中＋「ハイパーフォーム」を含む自スピリットのアタック → 発動して2ドロー＋無償召喚
    const s1 = game("cb10-009-hit")
    const k = putOnField(s1, "p1", KABUTO, 1)
    s1.players.p1.burst = GATACK
    const handBefore = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: k.instanceId }) === null, "ハイパーフォームでアタック")
    assert(s1.players.p1.burst === null, "CB10-009 バースト発動")
    assert(s1.players.p1.hand.length === handBefore + 2, "2枚ドロー")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === GATACK), "コストを支払わずに召喚された")

    // 6b. 「ハイパーフォーム」を含まない自スピリットのアタック → 発動しない
    const s2 = game("cb10-009-other")
    const v = putOnField(s2, "p1", VAN, 1)
    s2.players.p1.burst = GATACK
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: v.instanceId }) === null, "通常スピリットでアタック")
    assert(s2.players.p1.burst === GATACK, "別名では発動しない")

    // 6c. 手札にある CB10-009 は発動しない
    const s3 = game("cb10-009-hand")
    const k3 = putOnField(s3, "p1", KABUTO, 1)
    s3.players.p1.hand = [GATACK]
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: k3.instanceId }) === null, "アタック")
    assert(s3.players.p1.hand.includes(GATACK) && !s3.players.p1.field.spirits.some((sp) => sp.cardId === GATACK), "手札からは発動しない")

    // 6d. Q13829：アタック時効果の後に解決する（CB10-011 煌臨中アタック時：追加ターン予約 → その後に CB10-009 バースト発動）
    const s4 = game("cb10-009-q13829")
    const k4 = putOnField(s4, "p1", KABUTO2, 3)
    k4.kourinOrigins = [VAN]
    s4.players.p1.burst = GATACK
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: k4.instanceId }) === null, "CB10-011 アタック")
    const logOnAttack = s4.log.findIndex((l) => l.includes("追加ターン") || l.includes("追加のターン") || l.includes("自分のターン"))
    const logBurst = s4.log.findIndex((l) => l.includes("ガタック") && l.includes("バースト"))
    assert(logOnAttack >= 0 && logBurst > logOnAttack, `Q13829：アタック時効果(${logOnAttack})の後にバースト発動(${logBurst}) [${s4.log.slice(-6).join(" | ")}]`)
    assert(s4.players.p1.field.spirits.some((sp) => sp.cardId === GATACK), "ガタックも召喚された")
}

console.log("=== 7. フラッシュ全禁止（BSC22-X03）でバトル入れ替え召喚（BS07-022）が止まる ===")
{
    // 禁止あり：BSC22-X03 (Lv2 + ソウルコア) アタック → p2 がカラカロッサムでブロック → ブロック後のフラッシュで BS07-022 が止まる
    const setupSwap = (seed: string, withLock: boolean) => {
        const s = game(seed)
        const atk = putOnField(s, "p1", withLock ? KING_TAUROS : VAN, withLock ? 3 : 1)
        if (withLock) s.players.p1.soulCore = { zone: "instance", instanceId: atk.instanceId }
        const kara = putOnField(s, "p2", KARAKA, 1)
        s.players.p2.hand = [SWAP_SUMMON]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
        assert(handleAction(s, "p2", { type: "block", instanceId: kara.instanceId }) === null, "カラカロッサムでブロック")
        return { s, kara }
    }
    const { s: sFree, kara: karaFree } = setupSwap("swap-free", false)
    assert(handleAction(sFree, "p2", { type: "summon", handIndex: 0, substituteInstanceId: karaFree.instanceId }) === null, "禁止なし：BS07-022 入れ替え召喚できる")
    const { s: sLocked, kara: karaLocked } = setupSwap("swap-locked", true)
    assert(handleAction(sLocked, "p2", { type: "summon", handIndex: 0, substituteInstanceId: karaLocked.instanceId }) !== null, "BSC22-X03 フラッシュ全禁止中：BS07-022 入れ替え召喚できない")
    assert(sLocked.players.p2.hand.includes(SWAP_SUMMON), "手札に残る")
}

console.log("=== 8. 前の操作で残った「代価は払い済み」の印で、次のフラッシュ効果の代価を免れない ===")
{
    const s = kabutoAttack("stale-settled", 10)
    s.players.p2.hand = [OBTHE]
    s.players.p2.trashCards = [HADES]
    s.flashTaxSettled = "p2"
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "式鬼神オブザデッド使用")
    assert(s.players.p2.reserve === 0, `古い印があっても代価3を払う（残り=${s.players.p2.reserve}）`)
}

// 参照のみ（lint の未使用回避は不要だが実カード確認）
assert(getCard(FIELD_MAGIC_HOST).name.length > 0 && getCard(FIELD_MAGIC_CARD).name.length > 0 && getCard(TEGAMOTO_BRAVE).name.length > 0, "補助カード確認")

console.log("すべてのチェックに合格しました 🎉（part2333）")
