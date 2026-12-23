// smoke パート1905（BS41 u22：BS41-081 天空の泉・BS41-092 アフターイメージ。imajinSymbolsZero・cantSummonPick）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { resolveFunsai } from "../../server/src/logic/keywords/funsai"
import { removeCores } from "../../server/src/logic/coreRemoval"
import { destroySpirit } from "../../server/src/logic/removal"
import { instanceSymbolCount, countSymbols } from "../../shared/rules/symbols"
import { summonDenial as sharedSummonDenial } from "../../shared/rules/summonGate"
import { autoPayPlan, coreRemovalCapacity, costSpendableOn } from "../../shared/rules/coreGate"

const C031 = "BS41-031" // 封王獣レオポーン（緑・スピリット・コスト5・Lv1(1)/Lv2(3)/Lv3(5)）
const C081 = "BS41-081" // 天空の泉（黄・ネクサス・コスト3・Lv1(0)/Lv2(2)）
const C092 = "BS41-092" // アフターイメージ（黄・マジック・コスト2）
const FUNSAI_SPIRIT = "BS04-063" // 二刀流のアムブローズ（青・スピリット・【粉砕】）
const AWAKEN_SPIRIT = "BS01-013" // タウロスナイト（赤・スピリット・【覚醒】）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const IMAJIN = "BS35-067" // 武龍魔神（赤・異魔神ブレイヴ・コスト5・シンボル赤1・左右合体条件コスト4以上）
const NORMAL_BRAVE = "BS10-063" // 飛槍獣バリ・スター（赤・通常ブレイヴ・コスト5・シンボル赤1）
const ARMOR_YELLOW = "BS35-040" // 白・スピリット・コスト4・Lv3(4)で【超装甲：赤/白/黄】・シンボル白1
const COST4_SPIRIT = "BS01-012" // トライソードン（赤・スピリット・コスト4・シンボル赤1）
const TENREI = "BS41-048" // 天使フォレスティエル（黄・スピリット・コスト2・系統：天霊）
const TRASH_FREEZE = "BS35-084" // 巨顔石の森（青・ネクサス・トラッシュ凍結）
const KENJU = "BS21-020" // ハリモグリ（緑・スピリット・コスト2・系統：剣獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const ROCK_GOLEM = "BS24-075" // アルティメット・ロックゴレム（青・アルティメット・コスト4・Lv4 Uトリガーでコスト1につき2枚破棄）
const DARK_ZAGI = "BSC24-040" // 暗黒破壊神ダークザギ（青・スピリット・コスト7・召喚時 chooseActionMode で自分か相手のデッキ8枚破棄）
const SHUTOUT = "BS28-079" // シャットアウト（白・マジック・コスト4・【トリガーカウンター】ヒット札が白ならガード）
const WHITE1 = "BS01-074" // バーサーカー・ガン（白・スピリット・コスト1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C031).name === "封王獣レオポーン" && getCard(C031).type === "spirit" && getCard(C031).cost === 5, "BS41-031は封王獣レオポーン")
    assert(getCard(C081).name === "天空の泉" && getCard(C081).type === "nexus" && getCard(C081).cost === 3, "BS41-081は天空の泉")
    assert(getCard(C092).name === "アフターイメージ" && getCard(C092).type === "magic" && getCard(C092).cost === 2, "BS41-092はアフターイメージ")
    assert(getCard(FUNSAI_SPIRIT).name === "二刀流のアムブローズ", "FUNSAI_SPIRITは【粉砕】持ち")
    assert(getCard(AWAKEN_SPIRIT).name === "タウロスナイト", "AWAKEN_SPIRITは【覚醒】持ち")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(IMAJIN).name === "武龍魔神" && getCard(IMAJIN).braveKind === "imajin" && getCard(IMAJIN).symbol.length === 1, "IMAJINはシンボル1の異魔神")
    assert(getCard(NORMAL_BRAVE).name === "飛槍獣バリ・スター" && getCard(NORMAL_BRAVE).braveKind === "normal" && getCard(NORMAL_BRAVE).symbol.length === 1, "NORMAL_BRAVEは通常ブレイヴ")
    assert(getCard(ARMOR_YELLOW).cost === 4 && getCard(ARMOR_YELLOW).symbol.length === 1, "ARMOR_YELLOWはコスト4・シンボル1")
    assert(getCard(COST4_SPIRIT).name === "トライソードン" && getCard(COST4_SPIRIT).cost === 4, "COST4_SPIRITはコスト4")
    assert(getCard(TENREI).name === "天使フォレスティエル" && getCard(TENREI).family.includes("天霊"), "TENREIは天霊スピリット")
    assert(getCard(TRASH_FREEZE).name === "巨顔石の森" && getCard(TRASH_FREEZE).type === "nexus", "TRASH_FREEZEは巨顔石の森")
    assert(getCard(ROCK_GOLEM).name === "アルティメット・ロックゴレム" && getCard(ROCK_GOLEM).cost === 4, "ROCK_GOLEMはアルティメット・ロックゴレム")
    assert(getCard(DARK_ZAGI).name === "暗黒破壊神ダークザギ" && getCard(DARK_ZAGI).type === "spirit", "DARK_ZAGIは暗黒破壊神ダークザギ")
    assert(getCard(SHUTOUT).name === "シャットアウト" && getCard(WHITE1).colors.includes("white") && getCard(WHITE1).cost === 1, "SHUTOUTとWHITE1確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

console.log("=== 1. BS41-081-e1: 異魔神ブレイヴのシンボルが0（スピリット状態・合体中・お互い・通常ブレイヴは不変） ===")
{
    const s = game("081-sym")
    const myImajin = putSpirit(s, "p1", IMAJIN, 1)
    const oppImajinSpirit = putSpirit(s, "p2", IMAJIN, 1)
    const oppHost = putSpirit(s, "p2", COST4_SPIRIT, 1)
    const oppImajinCombined = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p2", oppHost, oppImajinCombined, { slot: "left" })
    const myNormalBrave = putSpirit(s, "p1", NORMAL_BRAVE, 1)
    refreshLevelAsOverrides(s)

    // 配置前はシンボルあり
    assert(instanceSymbolCount(myImajin) === 1, "配置前: 自分のスピリット状態異魔神はシンボル1")
    assert(instanceSymbolCount(oppImajinSpirit) === 1, "配置前: 相手のスピリット状態異魔神はシンボル1")
    assert(instanceSymbolCount(oppHost) === 2, "配置前: 異魔神合体スピリットはシンボル2")
    assert(instanceSymbolCount(myNormalBrave) === 1, "配置前: 通常ブレイヴはシンボル1")

    // 天空の泉を配置
    putNexus(s, "p1", C081, 0)

    assert(instanceSymbolCount(myImajin) === 0, "081-e1: 自分のスピリット状態異魔神はシンボル0（Q22809）")
    assert(instanceSymbolCount(oppImajinSpirit) === 0, "081-e1: 相手のスピリット状態異魔神はシンボル0（Q22809）")
    assert(instanceSymbolCount(oppHost) === 1, "081-e1: 合体中異魔神のシンボルが0になりホスト分の1だけ残る（Q22809）")
    assert(countSymbols(s.players.p1, ["red"]) === 1, "081-e1: 通常ブレイヴの赤シンボル1つだけ軽減に数えられる")
    assert(instanceSymbolCount(myNormalBrave) === 1, "081-e1: 普通のブレイヴは変わらない")
}

console.log("=== 2. BS41-081-e1: 【超装甲：黄】スピリット合体は0にならない／左右合体で片方だけ耐性なら両方残る（Q22810・Q22811） ===")
{
    const s = game("081-armor")
    putNexus(s, "p1", C081, 0)

    // 相手(p2)の【超装甲：黄】Lv3スピリット単体と異魔神を合体
    const armorHost = putSpirit(s, "p2", ARMOR_YELLOW, 4) // Lv3(4コア)で【超装甲：赤/白/黄】
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p2", armorHost, imajin, { slot: "left" })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(armorHost) === 2, "Q22810: 【超装甲：黄】スピリットと合体した異魔神はシンボル0にならない")

    // 右側に耐性のないスピリットも合体させる（左右2体合体）
    const plainHost = putSpirit(s, "p2", COST4_SPIRIT, 1)
    attachBrave(s, "p2", plainHost, imajin, { slot: "right" })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(armorHost) === 2, "Q22811: 左右合体の耐性あり側もシンボル2のまま")
    assert(instanceSymbolCount(plainHost) === 2, "Q22811: 左右合体の耐性なし側も異魔神シンボルが残りシンボル2のまま")

    // 耐性あり側のコアを減らしてLv2（【超装甲：黄】なし）にすると両方0になる
    armorHost.cores = 2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(armorHost) === 1, "耐性消失後: 左側ホストの異魔神シンボルが0になる")
    assert(instanceSymbolCount(plainHost) === 1, "耐性消失後: 右側ホストの異魔神シンボルも0になる")
}

console.log("=== 3. BS41-081-e2: 系統「異魔神」ブレイヴカードを手札からも効果でも召喚できない（通常ブレイヴは召喚可） ===")
{
    const s = game("081-summon")
    putNexus(s, "p1", C081, 0)

    // 手札からの通常召喚が止まる（自分・相手とも）
    s.players.p1.hand = [IMAJIN, NORMAL_BRAVE]
    const errImajin = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(errImajin !== null, "081-e2: 異魔神ブレイヴを手札から召喚できない")
    assert(s.players.p1.hand.includes(IMAJIN), "081-e2: 異魔神ブレイヴが手札に残る")
    assert(sharedSummonDenial(s, { pid: "p1", cardId: IMAJIN, from: "hand", cause: "normal" }) !== null, "081-e2: 共有層（クライアント側）でも召喚不可と判定される")

    // 相手側でも召喚できない（お互い）
    s.players.p2.hand = [IMAJIN]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave", family: "異魔神" } })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(IMAJIN), "081-e2: 相手の効果による異魔神ブレイヴ召喚も止まる")

    // 効果による召喚も止まる
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave", family: "異魔神" } })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.includes(IMAJIN), "081-e2: 効果による異魔神ブレイヴの召喚も止まる")

    // 通常のブレイヴは召喚できる
    const errNormal = handleAction(s, "p1", { type: "summon", handIndex: 1 })
    assert(errNormal === null, "081-e2: 系統「異魔神」でない通常のブレイヴは召喚できる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NORMAL_BRAVE), "081-e2: 通常ブレイヴが場に出た")
}

console.log("=== 4. BS41-081-e3: Lv2 ドローステップは引くかわりにトラッシュの天霊1枚を戻す（強制置換・Q22812） ===")
{
    // Lv2: ドローせずトラッシュの天霊を回収（対話ありでも確認を出さず強制置換）
    const s = game("081-draw-lv2", true)
    putNexus(s, "p1", C081, 2)
    s.players.p1.hand = []
    s.players.p1.trashCards = [TENREI]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    runTurnStart(s)
    assert(s.pendingChoice === null, "081-e3: 強制置換のため任意確認が出ない（Q22812）")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === TENREI, "081-e3: トラッシュの天霊1枚が手札に戻った")
    assert(s.players.p1.deck.length === 3, "081-e3: 通常ドローは行われない")

    // Lv2 でトラッシュに天霊がいないときも通常ドローはできない（Q22812）
    const sEmpty = game("081-draw-empty")
    putNexus(sEmpty, "p1", C081, 2)
    sEmpty.players.p1.hand = []
    sEmpty.players.p1.trashCards = [VANILLA]
    sEmpty.players.p1.deck = [VANILLA, VANILLA]
    runTurnStart(sEmpty)
    assert(sEmpty.players.p1.hand.length === 0 && sEmpty.players.p1.deck.length === 2, "081-e3: 天霊が無くても通常ドローはできない（Q22812）")

    // 動かない: Lv1 のときは通常ドローが行われる
    const sLv1 = game("081-draw-lv1")
    putNexus(sLv1, "p1", C081, 0)
    sLv1.players.p1.hand = []
    sLv1.players.p1.trashCards = [TENREI]
    sLv1.players.p1.deck = [VANILLA, VANILLA]
    runTurnStart(sLv1)
    assert(sLv1.players.p1.hand.length === 1 && sLv1.players.p1.hand[0] === VANILLA, "081-e3 動かない: Lv1では通常ドローが行われる")
    assert(sLv1.players.p1.trashCards.includes(TENREI), "081-e3 動かない: Lv1ではトラッシュの天霊は戻らない")
}

console.log("=== 5. BS41-092-e3: 相手の効果で破棄される途中で無償発揮し、残りは破棄されない（Q25545・Q25546） ===")
{
    // Q25545: 12枚破棄の5枚目でめくれたら、それ以降（6〜12枚目）は破棄されない
    const s = game("092-mill-stop")
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, C092, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 12 }, undefined, ["blue"], "magic")
    assert(s.players.p2.deck.length === 9, `Q25545: 5枚目で破棄が止まり残り9枚が残る（実際: ${s.players.p2.deck.length}）`)
    assert(s.players.p2.trashCards.length === 5 && s.players.p2.trashCards.includes(C092), "Q25545: 5枚目までがトラッシュにある")

    // そのターン中の追加の相手デッキ破棄も防ぐ
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["blue"], "magic")
    assert(s.players.p2.deck.length === 9, "Q25545: 同じターンの後続の相手デッキ破棄も防ぐ")

    // Q25546: 巨顔石の森（トラッシュ凍結）があってもトラッシュに置かれる前に発揮してデッキ破棄を止める
    const sFreeze = game("092-mill-freeze")
    putNexus(sFreeze, "p1", TRASH_FREEZE, 0)
    sFreeze.players.p2.deck = [VANILLA, C092, VANILLA, VANILLA, VANILLA]
    resolveAction(sFreeze, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["blue"], "magic")
    assert(sFreeze.players.p2.deck.length === 3, `Q25546: トラッシュ凍結中でも2枚目で止まり残り3枚（実際: ${sFreeze.players.p2.deck.length}）`)
}

console.log("=== 6. BS41-092-e1/e2: フラッシュで使うとこのターン相手の効果で破棄されず、自分の効果による破棄は止まらない ===")
{
    const s = game("092-flash")
    s.players.p1.hand = [C092]
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, "092-e1: フラッシュ効果を使用できた")

    // 相手の効果による破棄は止まる
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["blue"], "magic")
    assert(s.players.p1.deck.length === 5, "092-e2: 相手の効果による自分のデッキ破棄は止まる")

    // 自分の効果による破棄は止まらない
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 2 }, undefined, ["blue"], "magic")
    assert(s.players.p1.deck.length === 3, "092-e2 動かない: 自分の効果によるデッキ破棄は止まらない")
}

console.log("=== 7. BS41-092-e0: 相手のデッキ破棄効果発揮前に手札から使用できる（複合効果・粉砕・辞退・条件不成立） ===")
{
    // 7a. 複合効果（相手の手札破棄→デッキ破棄）の発揮前に使用でき、手札破棄より先に使える
    const s = game("092-before-seq", true)
    s.players.p2.hand = [C092]
    s.players.p2.reserve = 2
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(
        s,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "discard", from: "hand", side: "opponent", count: 1 },
                { type: "discard", from: "deck", side: "opponent", count: 5 },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.action.type === "millInterruptUse", "092-e0: 複合効果の発揮前にp2へ使用確認が出る")
    assert(s.players.p2.hand.includes(C092), "092-e0: 手札破棄がまだ走っておらずアフターイメージが手札にある")
    const errUse = handleAction(s, "p2", { type: "resolveChoice", option: "使用する" })
    assert(errUse === null, "092-e0: 使用するを選べる")
    // 対話時のコスト支払い確認が出たらリザーブから払う
    if (s.pendingChoice?.effectCostPay !== undefined) {
        const errPay = handleAction(s, "p2", { type: "resolveChoice", paySources: [] })
        assert(errPay === null, "092-e0: コスト2を支払って解決できる")
    }
    assert(s.pendingChoice === null, "092-e0: 解決完了後に選択待ちが残らない")
    assert(s.players.p2.deck.length === 5, `092-e0: フラッシュ効果により後続のデッキ破棄5枚が止まる（実際: ${s.players.p2.deck.length}）`)
    assert(s.players.p2.trashCards.includes(C092), "092-e0: 使用したアフターイメージはトラッシュへ")

    // 7b. 【粉砕】の発揮前にも使用できる
    const sFun = game("092-before-funsai", true)
    const funSp = putSpirit(sFun, "p1", FUNSAI_SPIRIT, 3) // Lv2
    sFun.players.p2.hand = [C092]
    sFun.players.p2.reserve = 2
    sFun.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveFunsai(sFun, "p1", funSp)
    assert(sFun.pendingChoice !== null && sFun.pendingChoice.pid === "p2" && sFun.pendingChoice.action.type === "millInterruptUse", "092-e0: 【粉砕】発揮前に使用確認が出る")
    assert(handleAction(sFun, "p2", { type: "resolveChoice", option: "使用する" }) === null, "092-e0: 【粉砕】前に使用するを選べる")
    if (sFun.pendingChoice?.effectCostPay !== undefined) {
        assert(handleAction(sFun, "p2", { type: "resolveChoice", paySources: [] }) === null, "092-e0: 【粉砕】前のコスト支払い完了")
    }
    assert(sFun.pendingChoice === null, "092-e0: 【粉砕】再開後も選択待ちなし")
    assert(sFun.players.p2.deck.length === 5, "092-e0: 【粉砕】の破棄が0枚に止まる")

    // 7c. 使わないを選んだら元の効果がそのまま解決し、二重には聞かない
    const sDecline = game("092-before-decline", true)
    sDecline.players.p2.hand = [C092]
    sDecline.players.p2.reserve = 2
    sDecline.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(sDecline, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 3 }, undefined, ["blue"], "magic")
    assert(sDecline.pendingChoice !== null && sDecline.pendingChoice.action.type === "millInterruptUse", "092-e0: 確認が出る")
    assert(handleAction(sDecline, "p2", { type: "resolveChoice" }) === null, "092-e0: 辞退できる")
    assert(sDecline.pendingChoice === null, "092-e0: 辞退後は二重に聞かない")
    assert(sDecline.players.p2.deck.length === 2, "092-e0: 辞退後に元のデッキ破棄3枚が解決する")

    // 7d. 聞かない対照：コスト不足・自分のデッキ破棄・デッキ破棄でない効果
    const sNoCost = game("092-no-cost", true)
    sNoCost.players.p2.hand = [C092]
    sNoCost.players.p2.reserve = 0
    sNoCost.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    resolveAction(sNoCost, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 }, undefined, ["blue"], "magic")
    assert(sNoCost.pendingChoice === null && sNoCost.players.p2.deck.length === 1, "092-e0 動かない: コストを払えないときは聞かずにそのまま破棄")

    const sOwnMill = game("092-own-mill", true)
    sOwnMill.players.p1.hand = [C092]
    sOwnMill.players.p1.reserve = 5
    sOwnMill.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    resolveAction(sOwnMill, "p1", null, { type: "discard", from: "deck", side: "own", count: 2 }, undefined, ["blue"], "magic")
    assert(sOwnMill.pendingChoice === null && sOwnMill.players.p1.deck.length === 1, "092-e0 動かない: 自分の効果のデッキ破棄では聞かない")

    const sNotMill = game("092-not-mill", true)
    sNotMill.players.p2.hand = [C092]
    sNotMill.players.p2.reserve = 5
    resolveAction(sNotMill, "p1", null, { type: "draw", count: 1 }, undefined, ["blue"], "magic")
    assert(sNotMill.pendingChoice === null, "092-e0 動かない: デッキ破棄を含まない効果では聞かない")

    // 7e. Uトリガー（ヒットでデッキ破棄）: ヒット前ではなくヒット後に聞かれ、使うと破棄されない
    const sUtHit = game("092-ut-hit", true)
    const rockHit = createInstance(ROCK_GOLEM, sUtHit.turn, 2) // Lv4（Uトリガー有効）
    sUtHit.players.p1.field.ultimates.push(rockHit)
    sUtHit.phase = "attack"
    sUtHit.players.p2.hand = [C092]
    sUtHit.players.p2.reserve = 2
    sUtHit.players.p2.deck = [TENREI, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 先頭コスト2＜4でヒット→4枚破棄の予定
    assert(handleAction(sUtHit, "p1", { type: "attack", instanceId: rockHit.instanceId }) === null, "092-e0 Uトリガー(ヒット): アタック宣言できる")
    assert(sUtHit.players.p2.trashCards.includes(TENREI) && sUtHit.players.p2.deck.length === 6, "092-e0 Uトリガー(ヒット): 先にUトリガーの1枚がトラッシュへ置かれてヒットしている")
    assert(sUtHit.pendingChoice !== null && sUtHit.pendingChoice.pid === "p2" && sUtHit.pendingChoice.action.type === "millInterruptUse", "092-e0 Uトリガー(ヒット): ヒット後・ヒット効果発揮前に使用確認が出る")
    assert(handleAction(sUtHit, "p2", { type: "resolveChoice", option: "使用する" }) === null, "092-e0 Uトリガー(ヒット): 使用するを選べる")
    if (sUtHit.pendingChoice?.effectCostPay !== undefined) {
        assert(handleAction(sUtHit, "p2", { type: "resolveChoice", paySources: [] }) === null, "092-e0 Uトリガー(ヒット): コスト支払い完了")
    }
    assert(sUtHit.pendingChoice === null, "092-e0 Uトリガー(ヒット): 解決後に選択待ちなし")
    assert(sUtHit.players.p2.deck.length === 6, `092-e0 Uトリガー(ヒット): ヒット効果の4枚破棄が止まり6枚残る（実際: ${sUtHit.players.p2.deck.length}）`)

    // 7f. Uトリガー（不ヒット）: ヒットしなければ聞かれない
    const sUtMiss = game("092-ut-miss", true)
    const rockMiss = createInstance(ROCK_GOLEM, sUtMiss.turn, 2)
    sUtMiss.players.p1.field.ultimates.push(rockMiss)
    sUtMiss.phase = "attack"
    sUtMiss.players.p2.hand = [C092]
    sUtMiss.players.p2.reserve = 2
    sUtMiss.players.p2.deck = [COST4_SPIRIT, VANILLA, VANILLA, VANILLA, VANILLA] // 先頭コスト4（同コスト）で不ヒット
    assert(handleAction(sUtMiss, "p1", { type: "attack", instanceId: rockMiss.instanceId }) === null, "092-e0 Uトリガー(不ヒット): アタック宣言できる")
    assert(sUtMiss.pendingChoice === null, "092-e0 Uトリガー(不ヒット): ヒットしなかったため確認が出ない")
    assert(sUtMiss.players.p2.hand.includes(C092) && sUtMiss.players.p2.deck.length === 4, "092-e0 Uトリガー(不ヒット): アフターイメージは手札に残り、デッキは置いた1枚だけ減る")

    // 7g. Uトリガー（【トリガーカウンター】でガード）: トリガーカウンターが先に聞かれ、ガードされたら聞かれない
    const sUtGuard = game("092-ut-guard", true)
    const rockGuard = createInstance(ROCK_GOLEM, sUtGuard.turn, 2)
    sUtGuard.players.p1.field.ultimates.push(rockGuard)
    sUtGuard.phase = "attack"
    sUtGuard.players.p2.hand = [SHUTOUT, C092]
    sUtGuard.players.p2.reserve = 6
    sUtGuard.players.p2.deck = [WHITE1, VANILLA, VANILLA, VANILLA, VANILLA] // 白コスト1でヒット→シャットアウトでガード可
    assert(handleAction(sUtGuard, "p1", { type: "attack", instanceId: rockGuard.instanceId }) === null, "092-e0 Uトリガー(ガード): アタック宣言できる")
    assert(sUtGuard.pendingChoice !== null && sUtGuard.pendingChoice.pid === "p2" && sUtGuard.pendingChoice.action.type === "uTrigger", "092-e0 Uトリガー(ガード): 【トリガーカウンター】が先に聞かれる")
    assert(handleAction(sUtGuard, "p2", { type: "resolveChoice", option: "発動する" }) === null, "092-e0 Uトリガー(ガード): シャットアウトを発動できる")
    if (sUtGuard.pendingChoice?.effectCostPay !== undefined) {
        assert(handleAction(sUtGuard, "p2", { type: "resolveChoice", paySources: [] }) === null, "092-e0 Uトリガー(ガード): シャットアウトのコスト支払い完了")
    }
    assert(sUtGuard.pendingChoice === null, "092-e0 Uトリガー(ガード): ガードされたのでアフターイメージは聞かれない")
    assert(sUtGuard.players.p2.hand.includes(C092) && sUtGuard.players.p2.deck.length === 4, "092-e0 Uトリガー(ガード): アフターイメージを使わずに破棄を免れる")

    // 7h. 選択肢の1つがデッキ破棄の効果（BSC24-040 暗黒破壊神ダークザギ）: 選ぶ前に聞かれ、使うと破棄されない
    const sMode = game("092-mode", true)
    sMode.players.p1.hand = [DARK_ZAGI]
    sMode.players.p1.reserve = 8
    sMode.players.p2.hand = [C092]
    sMode.players.p2.reserve = 2
    sMode.players.p2.deck = Array.from({ length: 10 }, () => VANILLA)
    assert(handleAction(sMode, "p1", { type: "summon", handIndex: 0 }) === null, "092-e0 選択肢: ダークザギを召喚できる")
    assert(sMode.pendingChoice !== null && sMode.pendingChoice.pid === "p2" && sMode.pendingChoice.action.type === "millInterruptUse", "092-e0 選択肢: モード選択の前にp2へアフターイメージの確認が出る")
    assert(handleAction(sMode, "p2", { type: "resolveChoice", option: "使用する" }) === null, "092-e0 選択肢: アフターイメージを使用できる")
    if (sMode.pendingChoice?.effectCostPay !== undefined) {
        assert(handleAction(sMode, "p2", { type: "resolveChoice", paySources: [] }) === null, "092-e0 選択肢: コスト支払い完了")
    }
    assert(sMode.pendingChoice !== null && sMode.pendingChoice.pid === "p1" && sMode.pendingChoice.action.type === "chooseActionMode", "092-e0 選択肢: 解決後にp1のモード選択が出る")
    assert(handleAction(sMode, "p1", { type: "resolveChoice", option: "相手のデッキを破棄する" }) === null, "092-e0 選択肢: 相手デッキ破棄を選べる")
    assert(sMode.pendingChoice === null, "092-e0 選択肢: 完了後に選択待ちなし")
    assert(sMode.players.p2.deck.length === 10, `092-e0 選択肢: 相手デッキ破棄8枚が止まり10枚残る（実際: ${sMode.players.p2.deck.length}）`)

    // 7i. コストに相手のデッキ破棄が入っている効果（pay）: 発揮前に聞かれ、使うとコストの破棄が止まる
    const sPayCost = game("092-pay-cost", true)
    sPayCost.players.p2.hand = [C092]
    sPayCost.players.p2.reserve = 2
    sPayCost.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    resolveAction(
        sPayCost,
        "p1",
        null,
        { type: "pay", cost: { type: "discard", from: "deck", side: "opponent", count: 2 }, then: { type: "draw", count: 1 } },
        undefined,
        ["blue"],
        "magic",
    )
    assert(sPayCost.pendingChoice !== null && sPayCost.pendingChoice.pid === "p2" && sPayCost.pendingChoice.action.type === "millInterruptUse", "092-e0 コスト: pay のコストに相手デッキ破棄があるとき発揮前に確認が出る")
    assert(handleAction(sPayCost, "p2", { type: "resolveChoice", option: "使用する" }) === null, "092-e0 コスト: 使用するを選べる")
    if (sPayCost.pendingChoice?.effectCostPay !== undefined) {
        assert(handleAction(sPayCost, "p2", { type: "resolveChoice", paySources: [] }) === null, "092-e0 コスト: コスト支払い完了")
    }
    assert(sPayCost.pendingChoice === null, "092-e0 コスト: 解決後に選択待ちなし")
    assert(sPayCost.players.p2.deck.length === 5, `092-e0 コスト: コストの相手デッキ破棄2枚が止まり5枚残る（実際: ${sPayCost.players.p2.deck.length}）`)
}

console.log("=== 8. BS41-031 封王獣レオポーン: 【煌臨中】Lv2でスピリットすべての[ソウルコア]以外のコアは取り除けない ===")
{
    const s = game("031-protect", true)
    const soulZone = (pid: "p1" | "p2") => s.players[pid].soulCore?.zone
    const soulInst = (pid: "p1" | "p2") => (s.players[pid].soulCore?.zone === "instance" ? s.players[pid].soulCore.instanceId : undefined)
    // p1 に【煌臨中】Lv2（3コア）の封王獣レオポーンを置く
    const leopon = putSpirit(s, "p1", C031, 3)
    leopon.kourinOrigins = [VANILLA]
    // p1 に通常コア2＋ソウルコア1（計3コア）のスピリット、通常コア2のスピリット、ネクサス、アルティメットを置く
    const mySoulSp = putSpirit(s, "p1", VANILLA, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: mySoulSp.instanceId }
    const myNormalSp = putSpirit(s, "p1", VANILLA, 2)
    const myNexus = putNexus(s, "p1", C081, 2)
    const myUlt = createInstance(ULTIMATE, s.turn, 2)
    s.players.p1.field.ultimates.push(myUlt)
    // p2 にも通常コア2＋ソウルコア1（計3コア）のスピリットと通常コア2のスピリットを置く
    const oppSoulSp = putSpirit(s, "p2", VANILLA, 3)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSoulSp.instanceId }
    const oppNormalSp = putSpirit(s, "p2", VANILLA, 2)
    refreshLevelAsOverrides(s)

    // 8a. 共有層の判定（画面・サーバー一致）
    assert(costSpendableOn(s, "p1", mySoulSp) === 0, "031: スピリットの通常コアは支払い可能数0")
    assert(costSpendableOn(s, "p1", myNormalSp) === 0, "031: 通常コアのみスピリットも支払い可能数0")
    assert(coreRemovalCapacity(s, { ownerPid: "p1", target: mySoulSp, amount: 3, cause: "cost", actorPid: "p1" }).soul === true, "031: [ソウルコア]は支払い可能")
    assert(costSpendableOn(s, "p1", myNexus) === 2, "031: ネクサスの通常コアは守られない")
    assert(costSpendableOn(s, "p1", myUlt) === 2, "031: アルティメットの通常コアは守られない")

    // 8b. メインステップのコア移動：通常コアは不可、[ソウルコア]は可、ネクサス・アルティメットは可
    const errMoveNormal = handleAction(s, "p1", { type: "moveCore", instanceId: mySoulSp.instanceId, direction: "remove" })
    assert(errMoveNormal !== null, "031: スピリットから通常コアを移動できない（Q6534）")
    const errMoveSoul = handleAction(s, "p1", { type: "moveCore", instanceId: mySoulSp.instanceId, direction: "remove", soulCore: true })
    assert(errMoveSoul === null && soulZone("p1") === "reserve" && mySoulSp.cores === 2, "031: スピリットから[ソウルコア]は移動できる")
    // [ソウルコア]を戻して支払いテストへ
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: mySoulSp.instanceId, direction: "add", soulCore: true }) === null, "031: [ソウルコア]を戻せる")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: myNexus.instanceId, direction: "remove" }) === null, "031: ネクサスの通常コアは移動できる")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: myUlt.instanceId, direction: "remove" }) === null, "031: アルティメットの通常コアは移動できる")

    // 8c. コスト支払い：通常コアは拒否、[ソウルコア]は支払い可、autoPayPlan も通常コアを取らず[ソウルコア]を使う
    s.players.p1.reserve = 1
    // TENREI（黄・コスト2・黄軽減1）は天空の泉の黄シンボル1で実コスト1になる（維持コア1＋支払い1＝計2必要）
    s.players.p1.hand = [TENREI]
    const plan = autoPayPlan(s, "p1", 1)
    assert(plan !== null && plan.paySources.length === 0, "031: リザーブ1でコスト1を払える前提")
    s.players.p1.reserve = 0
    // ネクサスとアルティメットのコアを一時0にして、スピリットのみから払う状況を検証
    myNexus.cores = 0
    myUlt.cores = 0
    const planOnlySoul = autoPayPlan(s, "p1", 1)
    assert(
        planOnlySoul !== null &&
            planOnlySoul.paySources.length === 1 &&
            planOnlySoul.paySources[0]!.instanceId === mySoulSp.instanceId &&
            planOnlySoul.paySources[0]!.includeSoulCore === true,
        "031: autoPayPlan はスピリットの通常コアを使わず[ソウルコア]だけを使う",
    )
    assert(autoPayPlan(s, "p1", 2) === null, "031: スピリットの通常コアは使えないためコスト2は払えない（Q6535）")
    s.players.p1.reserve = 1 // 召喚の維持コア1
    const errPayNormal = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [{ instanceId: mySoulSp.instanceId, count: 1 }] })
    assert(errPayNormal !== null, "031: スピリットの通常コア指定での支払いは拒否（Q6535）")
    const errPaySoul = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [{ instanceId: mySoulSp.instanceId, count: 1, includeSoulCore: true }] })
    assert(errPaySoul === null && soulZone("p1") === "trash", `031: スピリットの[ソウルコア]での支払いは成功（err=${errPaySoul}, soul=${soulZone("p1")}）`)

    // 8d. 効果によるコア除去：2個取り除く効果で[ソウルコア]1個だけ取られ、対話でも確認が出ない／通常コアのみは0個
    const magicCause = { kind: "effect" as const, actorPid: "p1" as const, sourceInstanceId: undefined, sourceCardId: undefined, sourceType: "magic" as const, sourceColors: ["purple" as const], extraSourceTypes: undefined, scope: "targeted" as const }
    const removedNormalOnly = removeCores(s, "p2", oppNormalSp, 2, magicCause)
    assert(removedNormalOnly === 0 && oppNormalSp.cores === 2, "031: 通常コアのみのスピリットからは効果で0個しか取れない")
    const removedMixed = removeCores(s, "p2", oppSoulSp, 2, magicCause)
    assert(removedMixed === 1 && oppSoulSp.cores === 2 && soulZone("p2") === "reserve", "031: 効果で2個取るとき通常コア2個は残り[ソウルコア]1個だけ取られる")
    // 対話モードで removeCores アクションを通しても「[ソウルコア]を含めますか？」の確認が出ない
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSoulSp.instanceId }
    oppSoulSp.cores = 3
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "opponent", target: "one", count: 2, to: "reserve" }, oppSoulSp.instanceId, ["purple"], "magic")
    assert(s.pendingChoice === null, "031: 通常コア0・ソウルコアのみ可のときは確認を出さない")
    assert(oppSoulSp.cores === 2 && soulZone("p2") === "reserve", "031: アクション経由でも[ソウルコア]1個だけ取られた")

    // 8e. 【覚醒】：通常コア移動は拒否、[ソウルコア]1個の移動は可
    const awSp = putSpirit(s, "p1", AWAKEN_SPIRIT, 1)
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.soulCore = { zone: "instance", instanceId: mySoulSp.instanceId }
    mySoulSp.cores = 3
    const errAwNormal = handleAction(s, "p1", { type: "awaken", instanceId: awSp.instanceId, fromInstanceId: mySoulSp.instanceId, count: 1, includeSoulCore: false })
    assert(errAwNormal !== null, "031: 【覚醒】でスピリットの通常コアは動かせない")
    const errAwSoul = handleAction(s, "p1", { type: "awaken", instanceId: awSp.instanceId, fromInstanceId: mySoulSp.instanceId, count: 1, includeSoulCore: true })
    assert(errAwSoul === null && soulInst("p1") === awSp.instanceId && mySoulSp.cores === 2, "031: 【覚醒】で[ソウルコア]1個は動かせる")

    // 8f. 破壊されたらコアはすべてリザーブへ（Q6536）
    const p2ReserveBefore = s.players.p2.reserve
    destroySpirit(s, "p2", oppNormalSp.instanceId, "destroy")
    assert(s.players.p2.reserve === p2ReserveBefore + 2, "031 Q6536: 破壊されたスピリットの通常コアはすべてリザーブへ置かれる")

    // 8g. 動かない対照：Lv1 または 煌臨中でないときは通常コアを取り除ける
    leopon.cores = 1 // Lv1
    refreshLevelAsOverrides(s)
    assert(costSpendableOn(s, "p1", myNormalSp) === 2, "031 動かない: Lv1では通常コアは守られない")
    leopon.cores = 3 // Lv2 だが煌臨元なし
    leopon.kourinOrigins = []
    refreshLevelAsOverrides(s)
    assert(costSpendableOn(s, "p1", myNormalSp) === 2, "031 動かない: 煌臨中でないときは通常コアは守られない")
}

console.log("=== 9. BS41-031-e1: 《煌臨：剣獣/異合》で「剣獣」に重ねられ、それ以外には重ねられない ===")
{
    for (const [baseId, ok] of [[KENJU, true], [VANILLA, false]] as const) {
        const s = game(`031-kourin-${baseId}`)
        const base = putSpirit(s, "p1", baseId, 1)
        s.players.p1.hand = [C031]
        s.players.p1.reserve = 1
        s.players.p1.soulCore = { zone: "reserve" }
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
        assert((err === null) === ok && (base.cardId === C031) === ok, `031-e1: ${getCard(baseId).name}に《煌臨》${ok ? "できる" : "できない"}（${String(err)}）`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1905）")
