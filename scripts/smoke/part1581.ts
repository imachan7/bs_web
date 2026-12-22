// smoke パート1581（main 用：十二神皇編カードを使わない handUsageOptions・handAbilityTimingError 検証）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handAbilityTimingError } from "../../shared/magicTiming"
import { handUsageOptions } from "../../shared/rules/handUsage"

const MEERBAT = "BS15-011" // ミーアバット（紫・スピリット・コスト3・フラッシュ『お互いのアタックステップ』手札破棄）
const MEERBAT_EFF = "BS15-011-e2"
const LAMP = "BS12-083" // マジックランプ（赤・マジック・メイン＋フラッシュ両持ち）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SOKU = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2・【神速】）
const RESSHINSOKU = "BS16-X03" // 烈の覇王セイリュービ（緑・スピリット・コスト7・【烈神速】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MEERBAT).name === "ミーアバット" && getCard(MEERBAT).type === "spirit", "MEERBATはミーアバット")
    assert(getCard(LAMP).name === "マジックランプ" && getCard(LAMP).type === "magic", "LAMPはマジックランプ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(SOKU).name === "リーヴォルフ" && getCard(SOKU).type === "spirit", "SOKUはリーヴォルフ")
    assert(
        getCard(RESSHINSOKU).name === "烈の覇王セイリュービ" && getCard(RESSHINSOKU).type === "spirit",
        "RESSHINSOKUは烈の覇王セイリュービ",
    )
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. handAbilityTimingError（フラッシュの handActivated は自分のメイン可・相手メイン不可・バトル中可） ===")
{
    const s = game("hand-ability-timing")
    s.phase = "main"
    s.turnPlayer = "p1"
    assert(handAbilityTimingError(s, "p1", "flash", "spirit") === null, "自分のメインステップで共有判定が通る")
    assert(handAbilityTimingError(s, "p2", "flash", "spirit") !== null, "相手のメインステップで共有判定が拒否する")

    // バトル前のアタックステップでは不可
    s.phase = "attack"
    assert(handAbilityTimingError(s, "p1", "flash", "spirit") !== null, "バトル前のアタックステップは共有判定が拒否する")

    // バトル中のフラッシュタイミングでは優先権ありで通る
    const atk = put(s, "p1", VANILLA, 1)
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(atkErr === null && s.battle !== null && s.isFlashTiming, "アタック宣言でバトル中フラッシュに入る")
    assert(s.priorityPlayer === "p2", "最初は防御側 p2 に優先権がある")
    assert(handAbilityTimingError(s, "p1", "flash", "spirit") !== null, "優先権の無い p1 は共有判定が拒否する")
    assert(handAbilityTimingError(s, "p2", "flash", "spirit") === null, "優先権のある p2 は共有判定が通る")
}

console.log("=== 2. BS15-011 ミーアバット（discardSelf・timing:flash・phase:attack） ===")
{
    const s = game("meerbat-main-and-flash")
    const atk = put(s, "p1", VANILLA, 1)
    const def = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [MEERBAT]
    s.players.p2.hand = [MEERBAT]

    // 自分のメインステップ：phase:"attack" のため handAbility は不可、summon のみ可
    s.phase = "main"
    s.turnPlayer = "p1"
    const optsOwnMain = handUsageOptions(s, "p1", 0)
    const availOwnMain = optsOwnMain.filter((o) => o.usable || o.usableField)
    assert(availOwnMain.length === 1 && availOwnMain[0]?.kind === "summon", "自分のメインステップでは召喚のみ可")
    const mainErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: MEERBAT_EFF })
    assert(mainErr !== null, `ミーアバットは phase:"attack" のため自分のメインステップでは使えない (err=${mainErr})`)

    // 相手のメインステップ：召喚も handAbility も不可
    assert(handUsageOptions(s, "p2", 0).every((o) => o.denial !== null), "相手のメインステップではミーアバットは全て不可")
    const oppMainErr = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: MEERBAT_EFF })
    assert(oppMainErr !== null, "ミーアバットは相手のメインステップでは使えない")

    // バトル中のフラッシュタイミングでは使える（handUsageOptions も handAbility のみ1項目）
    s.phase = "attack"
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(atkErr === null && s.priorityPlayer === "p2", "アタック宣言で p2 に優先権")
    const availFlash = handUsageOptions(s, "p2", 0).filter((o) => o.usable || o.usableField)
    assert(
        availFlash.length === 1 && availFlash[0]?.kind === "handAbility" && availFlash[0].effectId === MEERBAT_EFF,
        "バトル中フラッシュではミーアバットの handAbility 1項目のみ usable",
    )
    const defBpBefore = effectiveBp(s, "p2", def)
    const atkBpBefore = effectiveBp(s, "p1", atk)
    const flashErr = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: MEERBAT_EFF })
    assert(flashErr === null, `ミーアバットがバトル中フラッシュで成功 (err=${flashErr})`)
    assert(s.players.p2.hand.length === 0 && s.players.p2.trashCards.includes(MEERBAT), "手札からトラッシュへ破棄される")
    assert(
        effectiveBp(s, "p2", def) === defBpBefore + 2000 || effectiveBp(s, "p1", atk) === atkBpBefore + 2000,
        "いずれかのスピリットに BP+2000 が適用される",
    )
}

console.log("=== 3. handUsageOptions：両持ちマジック（BS12-083）・召喚だけのカード（BS01-002） ===")
{
    const s = game("usage-magic-and-summon")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = [LAMP, VANILLA]

    // メイン＋フラッシュ両持ちマジックはメインステップで main / flash の2項目
    const lampMain = handUsageOptions(s, "p1", 0).filter((o) => o.usable || o.usableField)
    assert(lampMain.length === 2, `マジックランプはメインステップで2項目 (count=${lampMain.length})`)
    assert(lampMain.some((o) => o.kind === "magic" && o.timing === "main"), "main 項目がある")
    assert(lampMain.some((o) => o.kind === "magic" && o.timing === "flash"), "flash 項目がある")

    // 通常バニラはメインステップで summon 1項目のみ
    const vanillaMain = handUsageOptions(s, "p1", 1).filter((o) => o.usable || o.usableField)
    assert(vanillaMain.length === 1 && vanillaMain[0]?.kind === "summon", "バニラはメインステップで summon 1項目")

    // 相手メインステップではバニラもマジックも使えない
    s.players.p2.hand = [LAMP, VANILLA]
    assert(handUsageOptions(s, "p2", 0).every((o) => o.denial !== null), "相手メインステップではマジック不可")
    assert(handUsageOptions(s, "p2", 1).every((o) => o.denial !== null), "相手メインステップでは通常召喚不可")

    // バトル中フラッシュでは両持ちマジックが flash の1項目のみ、バニラは不可
    const atk = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    const lampFlash = handUsageOptions(s, "p2", 0).filter((o) => o.usable || o.usableField)
    assert(
        lampFlash.length === 1 && lampFlash[0]?.kind === "magic" && lampFlash[0]?.timing === "flash",
        "バトル中フラッシュではマジックは flash の1項目のみ",
    )
    assert(handUsageOptions(s, "p2", 1).every((o) => o.denial !== null), "バトル中フラッシュでは通常バニラ召喚不可")
}

console.log("=== 4. handUsageOptions：神速（BS01-053 リーヴォルフ） ===")
{
    const s = game("usage-soku")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = [SOKU]
    s.players.p2.hand = [SOKU]

    // 自分のメインステップでは通常召喚可、相手メインステップでは不可
    const ownMain = handUsageOptions(s, "p1", 0).filter((o) => o.usable || o.usableField)
    // メインでは通常召喚と「神速で召喚する（リザーブから払う）」の2項目（#1756）
    assert(ownMain.length === 2 && ownMain.every((o) => o.kind === "summon"), "メインで神速スピリット召喚可（通常＋神速の2項目）")
    assert(handUsageOptions(s, "p2", 0).every((o) => o.denial !== null), "相手メインステップでは神速スピリット不可")

    // バトル中フラッシュ：リザーブ十分なら神速召喚可（summon）
    const atk = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.priorityPlayer === "p2", "p2 にフラッシュ優先権")
    assert(handUsageOptions(s, "p1", 0).every((o) => o.denial !== null), "優先権の無い p1 は神速不可")

    s.players.p2.reserve = 3 // コスト2 + Lv1維持1 = 3
    const p2FlashOk = handUsageOptions(s, "p2", 0).filter((o) => o.usable)
    assert(p2FlashOk.length === 1 && p2FlashOk[0]?.kind === "summon", "バトル中フラッシュでリザーブ十分なら神速召喚が usable")

    // リザーブ不足・場コアあり：神速はリザーブ限定なので usable も usableField も false
    s.players.p2.reserve = 2
    put(s, "p2", VANILLA, 3)
    const p2FlashShort = handUsageOptions(s, "p2", 0)
    assert(p2FlashShort.every((o) => !o.usable && !o.usableField), "神速は場コア補填不可のためリザーブ不足なら使えない")
}

console.log("=== 5. handUsageOptions：烈神速（BS16-X03 烈の覇王セイリュービ） ===")
{
    const s = game("usage-resshinsoku")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = [RESSHINSOKU]
    s.players.p2.hand = [RESSHINSOKU]

    // 自分のメインステップでは通常召喚（summon）
    const ownMain = handUsageOptions(s, "p1", 0).filter((o) => o.usable)
    assert(ownMain.length === 1 && ownMain[0]?.kind === "summon" && ownMain[0].action.type === "summon", "メインで通常召喚可")

    // バトル中フラッシュ：トラッシュコア4個以下は不可、5個以上ならリザーブ0でも resshinsokuSummon が usable
    const atk = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.priorityPlayer === "p2", "p2 にフラッシュ優先権")

    s.players.p2.reserve = 0
    s.players.p2.trashCores = 4
    assert(handUsageOptions(s, "p2", 0).every((o) => o.denial !== null), "トラッシュコア4個では烈神速不可")

    s.players.p2.trashCores = 5
    const optsReady = handUsageOptions(s, "p2", 0).filter((o) => o.usable)
    assert(
        optsReady.length === 1 && optsReady[0]?.kind === "summon" && optsReady[0].action.type === "summon" && optsReady[0].mode.kind === "resshinsoku",
        "トラッシュコア5個以上で烈神速（mode:resshinsoku）が usable",
    )
    const err = handleAction(s, "p2", optsReady[0]!.action)
    assert(err === null, `烈神速召喚が成功する (err=${err})`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === RESSHINSOKU), "烈の覇王セイリュービがフィールドに出る")
}

console.log("すべてのチェックに合格しました 🎉（part1581）")
