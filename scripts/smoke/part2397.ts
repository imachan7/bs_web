// smoke パート2397（BS5253-u12：BS52-CP04・BS52-RV003・BS52-CP05・BS52-RV002 ＋ F5253-17〜19。docs/design/BS5253_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { coreProtectedBy } from "../../server/src/logic/coreGate"

const CP04 = "BS52-CP04" // 生命魔盾セフィラ・シンガータ（緑・神話ブレイヴ・コスト5）
const RV003 = "BS52-RV003" // 霊樹の守り神ブランボアー（緑・スピリット・コスト7）
const CP05 = "BS52-CP05" // 宝瓶魔銃エリシオンマグナム（白・神話ブレイヴ・コスト5）
const RV002 = "BS52-RV002" // 陰陽童（紫・スピリット・コスト2）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KOUDOU_SP = "BS10-X03" // 巨蟹武神キャンサード（緑・コスト6・光導/殻人）
const ARMOR_GREEN = "BS12-030" // 機人フォルセティ（白・コスト5・【重装甲：緑】）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const GW_GREEN = "BS45-X07" // 創界神ヘルメス（緑・創界神・非起幻）
const GW_KOUDOU = "BS47-10thX02" // 創界神ダン（全色・創界神/光導・非起幻）
const GW_RORO = "BS44-XX02" // 創界神ロロ（全色・創界神・非起幻・コスト3以上スピリットで神託）
const DANDE = "BS11-019" // ダンデラビット（緑・コスト3・召喚時ボイド→リザーブ1）
const ALEX = "BS43-071" // 選ばれし探索者アレックス（バースト耐性＋ライフ減少後バースト）
const FLASH_MAGIC = "BS01-125" // フレイムダンス等、軽量フラッシュマジックを確認して使う

// テスト用の系統：「起幻」を持つ創界神ネクサス（BS44-XX02 を複製して系統に「起幻」を追加）
const TEST_KIGEN_GW = "TEST-KIGEN-GW-2397"
{
    const base = getCard(GW_RORO)
    const kigenGw: CardData = {
        ...base,
        cardId: TEST_KIGEN_GW,
        name: "テスト起幻創界神",
        family: [...base.family, "起幻"],
    }
    CARD_DB.set(TEST_KIGEN_GW, kigenGw)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CP04).name === "生命魔盾セフィラ・シンガータ" && getCard(CP04).type === "brave" && getCard(CP04).cost === 5, "CP04確認")
    assert(getCard(RV003).name === "霊樹の守り神ブランボアー" && getCard(RV003).type === "spirit" && getCard(RV003).cost === 7, "RV003確認")
    assert(getCard(CP05).name === "宝瓶魔銃エリシオンマグナム" && getCard(CP05).type === "brave" && getCard(CP05).cost === 5, "CP05確認")
    assert(getCard(RV002).name === "陰陽童" && getCard(RV002).type === "spirit" && getCard(RV002).cost === 2, "RV002確認")
    assert(getCard(KOUDOU_SP).family.includes("光導") && getCard(KOUDOU_SP).cost >= 5, "KOUDOU_SP確認")
    assert(getCard(ARMOR_GREEN).name === "機人フォルセティ", "ARMOR_GREEN確認")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATE確認")
    assert(getCard(GW_GREEN).nexusKind === "grandwalker" && getCard(GW_GREEN).colors.includes("green"), "GW_GREEN確認")
    assert(getCard(GW_KOUDOU).nexusKind === "grandwalker" && getCard(GW_KOUDOU).family.includes("光導"), "GW_KOUDOU確認")
    assert(getCard(GW_RORO).nexusKind === "grandwalker" && !getCard(GW_RORO).family.includes("起幻"), "GW_RORO確認")
    assert(getCard(DANDE).name === "ダンデラビット" && getCard(DANDE).cost >= 3, "DANDE確認")
    assert(getCard(ALEX).name === "選ばれし探索者アレックス", "ALEX確認")
    assert(getCard(FLASH_MAGIC).type === "magic" && getCard(FLASH_MAGIC).flash === true, "FLASH_MAGIC確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => DANDE)
    s.players.p2.deck = Array.from({ length: 40 }, () => DANDE)
    return s
}

console.log("=== 1. BS52-CP04-e1: スピリット合体中アタック時 重疲労→創界神にコア1個（動く／動かない） ===")
{
    // 動く：相手スピリットを重疲労させて自分の創界神ネクサスにコア1個
    const s = game("cp04_e1_ok")
    const host = putOnField(s, "p1", KOUDOU_SP, 2)
    const brave = createInstance(CP04, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    const gw = putOnField(s, "p1", GW_GREEN, 2)
    const opp = putOnField(s, "p2", VANILLA, 2)
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(opp.isRested === true && opp.heavyRested === true, "Q20740：相手スピリットが重疲労した")
    assert(gw.cores === 3, `創界神にボイドからコア1個置かれた（${gw.cores}）`)

    // 動かない：重疲労させられる相手がいなければ（既に重疲労）発揮できず創界神にコアは置かれない
    const s2 = game("cp04_e1_ng")
    const host2 = putOnField(s2, "p1", KOUDOU_SP, 2)
    const brave2 = createInstance(CP04, s2.turn, 0)
    attachBrave(s2, "p1", host2, brave2)
    const gw2 = putOnField(s2, "p1", GW_GREEN, 2)
    const opp2 = putOnField(s2, "p2", VANILLA, 2)
    opp2.isRested = true
    opp2.heavyRested = true
    s2.phase = "attack"
    const err2 = handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(err2 === null, `アタック成功: ${err2}`)
    assert(gw2.cores === 2, `重疲労対象がいなければ創界神にコアは置かれない（${gw2.cores}）`)
}

console.log("=== 2. BS52-CP04-e2 (F5253-17): 神域 コア取り除き禁止（Q20741〜Q20743） ===")
{
    const s = game("cp04_e2")
    const gw = putOnField(s, "p1", GW_GREEN, 5)
    const brave = createInstance(CP04, s.turn, 0)
    attachBrave(s, "p1", gw, brave)
    const attacker = putOnField(s, "p1", KOUDOU_SP, 3)
    const ownAlly = putOnField(s, "p1", VANILLA, 2)
    ownAlly.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: ownAlly.instanceId }
    const oppSp = putOnField(s, "p2", VANILLA, 2)
    oppSp.soulCoreOn = true
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    const oppUlt = putOnField(s, "p2", ULTIMATE, 3)
    const oppArmor = putOnField(s, "p2", ARMOR_GREEN, 3)

    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, `光導スピリットでアタック: ${err}`)

    // Q20741：自分のスピリット・相手のスピリット/アルティメットすべてのコア（ソウルコア含む）はコスト支払いでも効果でも取り除けない
    assert(coreProtectedBy(s, { ownerPid: "p1", target: ownAlly, amount: 1, cause: "cost", actorPid: "p1" }), "Q20741：自分スピリットのコアはコスト支払いでも取り除けない")
    assert(coreProtectedBy(s, { ownerPid: "p1", target: ownAlly, amount: 1, cause: "cost", actorPid: "p1", soulMode: "soulOnly" }), "Q20741：自分スピリットの[ソウルコア]も取り除けない")
    assert(coreProtectedBy(s, { ownerPid: "p2", target: oppSp, amount: 1, cause: "cost", actorPid: "p2" }), "Q20741：相手スピリットのコアはコスト支払いでも取り除けない")
    assert(coreProtectedBy(s, { ownerPid: "p2", target: oppSp, amount: 1, cause: "effect", actorPid: "p1", soulMode: "soulOnly" }), "Q20741：相手スピリットの[ソウルコア]も効果で取り除けない")
    assert(coreProtectedBy(s, { ownerPid: "p2", target: oppUlt, amount: 1, cause: "effect", actorPid: "p1" }), "Q20741：相手アルティメットのコアも取り除けない")

    // 実際にフラッシュマジックのコスト支払いに自分スピリットのコアを使えないことを検証
    s.players.p1.reserve = 0
    s.players.p1.hand = [FLASH_MAGIC]
    handleAction(s, "p2", { type: "pass" })
    const magicErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(magicErr !== null, "Q20741：リザーブ0・場のスピリット保護中なのでマジックのコストを払えない")

    // Q20742：【重装甲：緑】を持つ相手スピリットのコアは取り除ける
    assert(!coreProtectedBy(s, { ownerPid: "p2", target: oppArmor, amount: 1, cause: "cost", actorPid: "p2" }), "Q20742：【重装甲：緑】の相手スピリットはコスト支払い可")
    assert(!coreProtectedBy(s, { ownerPid: "p2", target: oppArmor, amount: 1, cause: "effect", actorPid: "p1" }), "Q20742：【重装甲：緑】の相手スピリットは効果で取り除ける")

    // Q20743：場を離れるときは、その上のコアは通常どおり持ち主のリザーブへ置かれる
    const p2ResBefore = s.players.p2.reserve
    destroySpirit(s, "p2", oppSp.instanceId)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "Q20743：相手スピリットは破壊された")
    assert(s.players.p2.reserve === p2ResBefore + 2, `Q20743：破壊で離れたスピリット上のコア2個がリザーブへ（${p2ResBefore}→${s.players.p2.reserve}）`)

    // 条件外：ホストコアが4個以下になると解除される
    gw.cores = 4
    assert(!coreProtectedBy(s, { ownerPid: "p1", target: ownAlly, amount: 1, cause: "cost", actorPid: "p1" }), "ホストコア4個以下で保護が外れる")

    // 条件外：アタックが終われば解除される
    gw.cores = 5
    s.battle = null
    assert(!coreProtectedBy(s, { ownerPid: "p1", target: ownAlly, amount: 1, cause: "cost", actorPid: "p1" }), "アタック終了後は保護が外れる")

    // 条件外：対象系統以外のスピリットがアタックしても保護されない
    const nonKoudou = putOnField(s, "p1", VANILLA, 2)
    const errNon = handleAction(s, "p1", { type: "attack", instanceId: nonKoudou.instanceId })
    assert(errNon === null, `対象外系統でアタック: ${errNon}`)
    assert(!coreProtectedBy(s, { ownerPid: "p1", target: ownAlly, amount: 1, cause: "cost", actorPid: "p1" }), "対象系統以外のアタックでは保護されない")
}

console.log("=== 3. BS52-RV003-e1: 相手によって自分のライフが減ったとき手札から2コスト召喚 ===")
{
    // 動く：相手の効果で自分のライフが減ったとき、手札から2コスト支払って召喚できる
    const s = game("rv003_e1_ok")
    s.players.p1.hand = [RV003]
    s.players.p1.reserve = 5
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RV003), "相手によるライフ減少でブランボアーが召喚された")
    // ライフから+1リザーブ、召喚コスト2＋維持コア1で計3消費 → 5+1-3=3
    assert(s.players.p1.reserve === 3, `軽減せず固定2コスト+維持1コア消費（reserve=${s.players.p1.reserve}）`)

    // 動かない：自分の効果でライフが減ったときは誘発しない
    const s2 = game("rv003_e1_ng")
    s2.players.p1.hand = [RV003]
    s2.players.p1.reserve = 5
    resolveAction(s2, "p1", null, { type: "placeCores", from: "life", to: "reserve", count: 1 })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === RV003), "自分の効果によるライフ減少では召喚されない")
}

console.log("=== 4. BS52-RV003-e2: バトル相手消滅/破壊で回復＋ターン1回ライフ1個リザーブ（Q8251） ===")
{
    const s = game("rv003_e2")
    const brambo = putOnField(s, "p1", RV003, 3)
    const opp1 = putOnField(s, "p2", VANILLA, 1)
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: brambo.instanceId })
    declareBlock(s, "p2", opp1.instanceId)
    assert(brambo.isRested === true, "アタックで疲労中")
    // Q8251：相手自身がバトル相手を破壊しても回復＋ライフ1個リザーブ
    destroySpirit(s, "p2", opp1.instanceId)
    assert(brambo.isRested === false, "Q8251：相手がバトル相手を破壊してもブランボアーが回復した")
    assert(s.players.p2.life === 4, `Q8251：1回目は相手ライフが1減る（life=${s.players.p2.life}）`)

    // 同じターン2回目は回復だけでライフは減らない
    s.battle = null
    handleAction(s, "p1", { type: "attack", instanceId: brambo.instanceId })
    declareBlock(s, "p2", opp2.instanceId)
    destroySpirit(s, "p2", opp2.instanceId)
    assert(brambo.isRested === false, "2回目も回復する")
    assert(s.players.p2.life === 4, `2回目はターン1回済みなので相手ライフは減らない（life=${s.players.p2.life}）`)
}

console.log("=== 5. BS52-RV003-e3 (F5253-17): Lv2-3 バトル相手のコア取り除き禁止（Q8252〜Q8254） ===")
{
    const s = game("rv003_e3")
    const brambo = putOnField(s, "p1", RV003, 3) // Lv2
    const oppBattler = putOnField(s, "p2", VANILLA, 2)
    oppBattler.soulCoreOn = true
    s.players.p2.soulCore = { zone: "instance", instanceId: oppBattler.instanceId }
    const oppBench = putOnField(s, "p2", VANILLA, 2)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: brambo.instanceId })
    declareBlock(s, "p2", oppBattler.instanceId)

    // Q8252：バトルしている相手スピリットのコアはコスト支払いでも効果でも[ソウルコア]含め取り除けない
    assert(coreProtectedBy(s, { ownerPid: "p2", target: oppBattler, amount: 1, cause: "cost", actorPid: "p2" }), "Q8252：バトル相手スピリットのコアはコスト支払いでも取り除けない")
    assert(coreProtectedBy(s, { ownerPid: "p2", target: oppBattler, amount: 1, cause: "cost", actorPid: "p2", soulMode: "soulOnly" }), "Q8252：バトル相手スピリットの[ソウルコア]も取り除けない")
    // バトルしていない相手スピリットは取り除ける
    assert(!coreProtectedBy(s, { ownerPid: "p2", target: oppBench, amount: 1, cause: "cost", actorPid: "p2" }), "バトルしていない相手スピリットは取り除ける")

    // Q8254：場を離れたときは通常どおり持ち主のリザーブへ
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBattler.instanceId), "戻す前は場にいる")
    const resBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1, filter: { cost: { max: 1 }, rested: true } })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBattler.instanceId), "Q8254：手札に戻された")
    assert(s.players.p2.reserve === resBefore + 2, `Q8254：手札戻し時に上のコア2個がリザーブへ（${resBefore}→${s.players.p2.reserve}）`)

    // Q8253：【重装甲：緑】を持つバトル相手のコアは取り除ける
    const s2 = game("rv003_e3_armor")
    const brambo2 = putOnField(s2, "p1", RV003, 3) // Lv2
    const oppArmor = putOnField(s2, "p2", ARMOR_GREEN, 3)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: brambo2.instanceId })
    declareBlock(s2, "p2", oppArmor.instanceId)
    assert(!coreProtectedBy(s2, { ownerPid: "p2", target: oppArmor, amount: 1, cause: "cost", actorPid: "p2" }), "Q8253：【重装甲：緑】のバトル相手はコスト支払い可")

    // Lv1（コア1個）のときは保護しない
    const s3 = game("rv003_e3_lv1")
    const brambo3 = putOnField(s3, "p1", RV003, 1) // Lv1
    const opp3 = putOnField(s3, "p2", VANILLA, 2)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: brambo3.instanceId })
    declareBlock(s3, "p2", opp3.instanceId)
    assert(!coreProtectedBy(s3, { ownerPid: "p2", target: opp3, amount: 1, cause: "cost", actorPid: "p2" }), "Lv1では保護しない")
}

console.log("=== 6. BS52-CP05-e1 (F5253-18): モード選択＋合体していない創界神ネクサスの絞り込み（対話あり） ===")
{
    // 動く：モード②（合体していない相手の創界神ネクサスのコア3個をボイドへ）
    const s = game("cp05_e1_mode2", true)
    const host = putOnField(s, "p1", KOUDOU_SP, 2)
    const brave = createInstance(CP05, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    const oppGwUncombined = putOnField(s, "p2", GW_GREEN, 4)
    const oppGwCombined = putOnField(s, "p2", GW_KOUDOU, 4)
    attachBrave(s, "p2", oppGwCombined, createInstance(CP05, s.turn, 0))

    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `アタック成功: ${err}`)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "モード選択で中断した")
    assert(s.pendingChoice!.options?.length === 2, "モードが2つ提示される")
    const errPick = handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(errPick === null, `モード②を選択: ${errPick}`)
    // 合体していない創界神が1つだけなので自動でそれが選ばれ、コア3個がボイドへ（4→1）
    assert(oppGwUncombined.cores === 1, `合体していない創界神のコアが3個ボイドへ（${oppGwUncombined.cores}）`)
    assert(oppGwCombined.cores === 4, `合体中の創界神は対象外でコア4のまま（${oppGwCombined.cores}）`)

    // 動かない：相手の創界神がすべて合体中ならモード②を選んでもコアは減らない
    const s2 = game("cp05_e1_mode2_ng", true)
    const host2 = putOnField(s2, "p1", KOUDOU_SP, 2)
    attachBrave(s2, "p1", host2, createInstance(CP05, s2.turn, 0))
    const oppGwOnlyCombined = putOnField(s2, "p2", GW_KOUDOU, 4)
    attachBrave(s2, "p2", oppGwOnlyCombined, createInstance(CP05, s2.turn, 0))
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option", "対象がいなくても両方提示")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    assert(oppGwOnlyCombined.cores === 4, "合体中創界神はモード②の対象にできずコア4のまま")

    // 動く：モード①（合体していない相手スピリット1体をデッキの下へ）
    const s3 = game("cp05_e1_mode1", true)
    const host3 = putOnField(s3, "p1", KOUDOU_SP, 2)
    attachBrave(s3, "p1", host3, createInstance(CP05, s3.turn, 0))
    const oppSp = putOnField(s3, "p2", VANILLA, 2)
    s3.phase = "attack"
    handleAction(s3, "p1", { type: "attack", instanceId: host3.instanceId })
    handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! })
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "モード①で合体していない相手スピリットがデッキ下へ戻った")
}

console.log("=== 7. BS52-CP05-e2 & e3: 神域 相手リフレッシュステップ回復不可（Q20744） ===")
{
    const s = game("cp05_e2_e3")
    const gw = putOnField(s, "p1", GW_KOUDOU, 5)
    attachBrave(s, "p1", gw, createInstance(CP05, s.turn, 0))
    const oppSp = putOnField(s, "p2", VANILLA, 2)
    oppSp.isRested = true
    const oppGw = putOnField(s, "p2", GW_GREEN, 2)
    oppGw.isRested = true

    // 相手のターン開始（スタート→コア→ドロー→リフレッシュ）
    s.turnPlayer = "p2"
    s.phase = "start"
    runTurnStart(s)
    assert(oppSp.isRested === true, "相手リフレッシュステップで相手スピリットは回復しない")
    assert(oppGw.isRested === true, "相手リフレッシュステップで相手創界神ネクサスも回復しない")

    // Q20744：メインステップの効果では回復できる
    s.phase = "main"
    resolveAction(s, "p2", null, { type: "refresh", count: 1 })
    assert(!oppSp.isRested, "Q20744：メインステップの効果で相手スピリットは回復できる")
    resolveAction(s, "p2", null, { type: "refreshGrandwalkers", pick: { side: "own" } })
    assert(!oppGw.isRested, "Q20744：メインステップの効果で相手創界神ネクサスも回復できる")
}

console.log("=== 8. BS52-RV002-e1 & e2: ソウルコアありでアタック不可・相手効果耐性 ===")
{
    const s = game("rv002_e1_e2")
    const onmyo = putOnField(s, "p1", RV002, 1)
    onmyo.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: onmyo.instanceId }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: onmyo.instanceId }) !== null, "ソウルコアありでアタックできない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === onmyo.instanceId), "ソウルコアありで相手の効果を受けない")
}

console.log("=== 9. BS52-RV002-e3 (F5253-19): ボイド増加＆非起幻《神託》ライフ置換＋バースト効果不発揮（Q8248〜Q8250・Q28732・Q28733） ===")
{
    // 9a. ボイド増加置換 ＋ Q8248（アレックスのバースト発動→効果発揮せずトラッシュ） ＋ Q28732（相手効果のライフ減少にならない）
    const s = game("rv002_e3_void_burst")
    putOnField(s, "p1", RV002, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.life = 5
    s.players.p2.reserve = 5
    s.players.p2.hand = [DANDE, RV003] // RV003 は「相手によって自分のライフが減ったとき」召喚できる
    placeBurst(s, "p2", ALEX) // 「セットしているこのカードは相手の効果を受けない」ライフ減少後バースト
    const deckBefore = s.players.p2.deck.length
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `ダンデラビット召喚成功: ${err}`)
    assert(s.players.p2.life === 4, `ボイドではなく持ち主のライフから置かれた（life=${s.players.p2.life}）`)
    assert(s.players.p2.burst === null, "Q8248：アレックスは発動できた")
    assert(s.players.p2.trashCards.includes(ALEX), "Q8248：アレックスは効果を発揮せずトラッシュに置かれた")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === ALEX), "Q8248：アレックスは召喚されない")
    assert(s.players.p2.deck.length === deckBefore, "Q8248：アレックスのドローも発揮しない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === RV003), "Q28732：相手の効果でライフが減ったことにならずRV003は召喚されない")

    // 9b. 非起幻創界神への《神託》（配置時＆召喚時）はライフから置かれ、バースト効果は発揮しない
    const s2 = game("rv002_e3_oracle_nonkigen")
    putOnField(s2, "p1", RV002, 1)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.life = 5
    s2.players.p2.reserve = 10
    s2.players.p2.hand = [GW_RORO, DANDE]
    placeBurst(s2, "p2", ALEX)
    // 配置時《神託》：デッキ上3枚はすべて DANDE（コスト3スピリット＝ロロの神託対象3ヒット）
    const errDeploy = handleAction(s2, "p2", { type: "setNexus", handIndex: 0 })
    assert(errDeploy === null, `創界神ロロ配置成功: ${errDeploy}`)
    const roro = s2.players.p2.field.grandwalkers.find((g) => g.cardId === GW_RORO)!
    assert(roro !== undefined && roro.cores === 3, `非起幻創界神の配置時《神託》で3個置かれた（${roro?.cores}）`)
    assert(s2.players.p2.life === 2, `配置時《神託》の3個が持ち主のライフから置かれた（life=${s2.players.p2.life}）`)
    assert(s2.players.p2.trashCards.includes(ALEX) && !s2.players.p2.field.spirits.some((sp) => sp.cardId === ALEX), "《神託》ライフ減少でもアレックスは発動し効果を発揮せずトラッシュへ")

    // 召喚時《神託》（arrival）：コスト3のスピリット召喚でも1個ライフから置かれる
    const s2b = game("rv002_e3_oracle_arrival")
    putOnField(s2b, "p1", RV002, 1)
    const roroB = putOnField(s2b, "p2", GW_RORO, 0)
    s2b.turnPlayer = "p2"
    s2b.phase = "main"
    s2b.players.p2.life = 5
    s2b.players.p2.reserve = 10
    s2b.players.p2.hand = [KOUDOU_SP] // コスト6スピリット（召喚時ボイド効果なし）
    const errArr = handleAction(s2b, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(errArr === null, `召喚成功: ${errArr}`)
    assert(roroB.cores === 1, `召喚時《神託》で創界神に1個置かれた（${roroB.cores}）`)
    assert(s2b.players.p2.life === 4, `召喚時《神託》もライフから置かれた（life=${s2b.players.p2.life}）`)

    // 9c. 動かない：系統：「起幻」を持つ創界神ネクサスへの《神託》はボイドから置かれ、ライフは減らない
    const s3 = game("rv002_e3_oracle_kigen")
    putOnField(s3, "p1", RV002, 1)
    s3.turnPlayer = "p2"
    s3.phase = "main"
    s3.players.p2.life = 5
    s3.players.p2.reserve = 10
    s3.players.p2.hand = [TEST_KIGEN_GW]
    const errKigen = handleAction(s3, "p2", { type: "setNexus", handIndex: 0 })
    assert(errKigen === null, `起幻創界神配置成功: ${errKigen}`)
    const kigenInst = s3.players.p2.field.grandwalkers.find((g) => g.cardId === TEST_KIGEN_GW)!
    assert(kigenInst.cores === 3, `起幻創界神の《神託》で3個置かれた（${kigenInst.cores}）`)
    assert(s3.players.p2.life === 5, `起幻創界神の《神託》はボイドから置かれライフ5のまま（life=${s3.players.p2.life}）`)

    // 9d. Q28733：ライフが減らせない場合も置き換わり、コアは置けない（ボイド増加・非起幻《神託》の両方）
    const s4 = game("rv002_e3_q28733")
    putOnField(s4, "p1", RV002, 1)
    s4.turnPlayer = "p2"
    s4.phase = "main"
    s4.players.p2.life = 5
    s4.players.p2.reserve = 5
    s4.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p2" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "lifeGuard", side: "own", from: "effect", max: 0 } }],
    })
    resolveAction(s4, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s4.players.p2.life === 5 && s4.players.p2.reserve === 5, "Q28733：ライフが減らせないときボイドからもコアを増やせない")
    const roro4 = putOnField(s4, "p2", GW_RORO, 0)
    s4.players.p2.hand = [KOUDOU_SP]
    handleAction(s4, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(roro4.cores === 0 && s4.players.p2.life === 5, "Q28733：ライフが減らせないとき非起幻《神託》でもコアを置けない")

    // 9e. Q8249（効果を受けないスピリットの効果）・Q8250（「相手の効果では防げない」効果）でも置き換わる
    const s5 = game("rv002_e3_q8249_q8250")
    putOnField(s5, "p1", RV002, 1)
    const immuneSp = putOnField(s5, "p2", RV002, 1) // ソウルコアありで相手の効果を受けない
    immuneSp.soulCoreOn = true
    s5.players.p2.soulCore = { zone: "instance", instanceId: immuneSp.instanceId }
    s5.players.p2.life = 5
    s5.players.p2.reserve = 5
    // Q8249：相手の効果を受けないスピリットを発生源としたボイドコア増加
    resolveAction(s5, "p2", immuneSp, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["purple"], "spirit")
    assert(s5.players.p2.life === 4 && s5.players.p2.reserve === 6, "Q8249：効果を受けないスピリットの効果でもライフから置かれる")
    // Q8250：相手の効果では防げない（pierce付き相当）のボイドコア増加
    resolveAction(s5, "p2", immuneSp, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["purple"], "spirit")
    assert(s5.players.p2.life === 3 && s5.players.p2.reserve === 7, "Q8250：防げない効果でも移動元変更なのでライフから置かれる")

    // 9f. メインステップ以外（アタックステップ）では置き換わらない
    const s6 = game("rv002_e3_non_main")
    putOnField(s6, "p1", RV002, 1)
    s6.phase = "attack"
    s6.players.p2.life = 5
    s6.players.p2.reserve = 5
    resolveAction(s6, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s6.players.p2.life === 5 && s6.players.p2.reserve === 6, "アタックステップではボイドから置かれライフは減らない")

    // 9g. 回帰確認：BS32-011（リバイバル前・cantActivate）はライフ減少後にバーストを発動できない
    const s7 = game("rv002_vs_bs32_011")
    putOnField(s7, "p1", "BS32-011", 1)
    s7.turnPlayer = "p2"
    s7.phase = "main"
    s7.players.p2.life = 5
    s7.players.p2.reserve = 5
    placeBurst(s7, "p2", ALEX)
    resolveAction(s7, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s7.players.p2.life === 4 && s7.players.p2.burst === ALEX, "BS32-011（cantActivate）はバーストを発動させない")
}

console.log("すべてのチェックに合格しました 🎉（part2397）")
