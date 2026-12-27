// smoke パート2030（神煌臨編 BS44-u12：創界神周辺残り10枚＋P1〜P8）
import { assert, createGame, createInstance, currentLevel, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { destroyNexus } from "../../server/src/logic/removal"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { summonDenial } from "../../server/src/logic/summonGate"
import { grandwalkerSkillCost } from "../../shared/rules/grandwalker"
import { instLevels } from "../../shared/rules/level"
import { effectiveBp } from "../../shared/rules"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"

// 対象10枚
const C073 = "BS44-073" // アポローンの龍星神殿
const C075 = "BS44-075" // オシリスの地底神殿
const C10X = "BS44-10thX01" // 断罪ノ滅刃ジャッジメント・ドラゴン・ソード
const CCP1 = "BS44-CP01" // 世界幼竜グラン・ロロ・ドラゴン
const CCP3 = "BS44-CP03" // ブレイヴアイズ
const CRV1 = "BS44-RV001" // フォボス・ドラグーン
const CRV7 = "BS44-RV007" // 爆烈十紋刃
const CRV12 = "BS44-RV012" // トライアングルバン
const CX02 = "BS44-X02" // 冥界蛇神アウザール
const CXX1 = "BS44-XX01" // 世界龍グラン・ロロ・ドラゴン

// 補助カード
const APOLLON = "BS44-X07" // 創界神アポローン（赤・Lv1:0/Lv2:5・Lv1･2神技2）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・Lv1:0/Lv2:4・Lv1･2神技2・Lv2神技4）
const MINI_LOLO = "BS44-CP02" // 幼き創界神ロロ（Lv1･2『自分のメインステップ』ターン1回【神技：3】）
const DINO = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000/3000）
const SNAKE = "BS01-034" // バイ・パイソン（紫・妖蛇）
const COST9_SPIRIT = "BS06-X21" // 終焉の騎神ラグナ・ロック（コスト9）
const BRAVE_BP4 = "BS10-062" // 砲竜バル・ガンナー（ブレイヴ・BP+4000）
const BRAVE_COST2_MAKER = "BS43-RV025" // 手札のブレイヴすべてをコスト2[黄]にする（黄シンボル1）
const SEIKON = "BS10-006" // 星魂スピリット
const RED_KAIWATARI = "BS44-006" // シャーマント・ヒヒ（赤・界渡・コスト3）
const RED_KASHIN = "BS44-X01" // 太陽神星龍アポロヴルム（赤・化神・ダブルシンボル・Lv1 BP7000）
const RED_NEXUS = "BS01-101" // 古龍の縄張り（赤・通常ネクサス）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（BP<=20000）
const BURST_COST4 = "BS44-RV007" // バースト持ちコスト4

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].field.grandwalkers = []
        s.players[pid].field.combinedBraves = []
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].reserve = 10
        s.players[pid].trashCores = 0
        s.players[pid].life = 5
        s.players[pid].burst = null
        s.players[pid].deck = Array(20).fill(DINO)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: 失敗 (${err})`)
}

// 1. BS44-073 アポローンの龍星神殿（P1・e2・P2）
{
    // e1 (P1): 自分の赤の効果でオープン→手札に加えられる
    const s1 = game("bs44-073-e1-ok")
    s1.players.p1.deck = [C073, DINO, DINO]
    resolveAction(s1, "p1", null, { type: "revealOpen", count: 1 }, undefined, ["red"], "magic")
    assert(s1.players.p1.hand.includes(C073), "073-e1: 自分の赤の効果でオープンされ手札へ")

    // P1 動かない場面: 青の効果・相手の赤の効果でオープンされたら手札に加えられない
    const s1blue = game("bs44-073-e1-blue")
    s1blue.players.p1.deck = [C073, DINO, DINO]
    resolveAction(s1blue, "p1", null, { type: "revealOpen", count: 1 }, undefined, ["blue"], "magic")
    assert(!s1blue.players.p1.hand.includes(C073), "073-e1(P1負): 青の効果では手札に加わらない")

    const s1opp = game("bs44-073-e1-opp")
    s1opp.players.p1.deck = [C073, DINO, DINO]
    resolveAction(s1opp, "p2", null, { type: "revealOpen", from: "opponentDeck", count: 1 }, undefined, ["red"], "magic")
    assert(!s1opp.players.p1.hand.includes(C073), "073-e1(P1負): 相手の赤の効果では手札に加わらない")

    // e2: 自分のアタックステップで相手ライフ減少→1枚ドロー / メインステップではドローしない
    const s2 = game("bs44-073-e2")
    putNexus(s2, "p1", C073, 0)
    s2.phase = "attack"
    const before = s2.players.p1.hand.length
    resolveAction(s2, "p1", null, { type: "opponentLifeToReserve", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.hand.length === before + 1, "073-e2: 自分のアタックステップで相手ライフ減少時に1ドロー")

    s2.phase = "main"
    const beforeMain = s2.players.p1.hand.length
    resolveAction(s2, "p1", null, { type: "opponentLifeToReserve", count: 1 }, undefined, ["red"], "magic")
    assert(s2.players.p1.hand.length === beforeMain, "073-e2: メインステップではドローしない")

    // e3 (P2): Lv2で「創界神アポローン」Lv2コスト-1（5→4）、Lv1では効かない、別名は不変、場を離れると戻る
    const s3 = game("bs44-073-e3")
    const temple = putNexus(s3, "p1", C073, 0) // Lv1
    const apollon = putGw(s3, "p1", APOLLON, 4)
    const osiris = putGw(s3, "p1", OSIRIS, 3)
    refreshLevelAsOverrides(s3)
    assert(currentLevel(apollon).level === 1, "073-e3: 神殿Lv1ではアポローン4コアはLv1")
    temple.cores = 1 // Lv2
    refreshLevelAsOverrides(s3)
    assert(instLevels(apollon).find((l) => l.level === 2)?.cores === 4, "073-e3: 神殿Lv2でアポローンLv2コスト5→4")
    assert(currentLevel(apollon).level === 2, "073-e3: アポローン4コアでLv2になる")
    assert(currentLevel(osiris).level === 1, "073-e3(P2負): 別名オシリスには効かない")
    destroyNexus(s3, "p1", temple.instanceId)
    refreshLevelAsOverrides(s3)
    assert(instLevels(apollon).find((l) => l.level === 2)?.cores === 5, "073-e3(P2負): 神殿が場を離れるとLv2コスト5に戻る")
    assert(currentLevel(apollon).level === 1, "073-e3(P2負): 場を離れるとアポローン4コアはLv1に戻る")
}

// 2. BS44-075 オシリスの地底神殿（P1・e2・P3）
{
    // e1 (P1): 自分の紫の効果でオープン→手札へ / 赤・相手の紫では加わらない
    const s1 = game("bs44-075-e1")
    s1.players.p1.deck = [C075, DINO, DINO]
    resolveAction(s1, "p1", null, { type: "revealOpen", count: 1 }, undefined, ["purple"], "magic")
    assert(s1.players.p1.hand.includes(C075), "075-e1: 自分の紫の効果でオープンされ手札へ")

    const s1ng = game("bs44-075-e1-ng")
    s1ng.players.p1.deck = [C075, DINO, DINO]
    resolveAction(s1ng, "p1", null, { type: "revealOpen", count: 1 }, undefined, ["red"], "magic")
    assert(!s1ng.players.p1.hand.includes(C075), "075-e1(P1負): 赤の効果では手札に加わらない")

    // e2: 自分のエンドステップにトラッシュの妖蛇スピリット1枚を手札へ
    const s2 = game("bs44-075-e2")
    putNexus(s2, "p1", C075, 0)
    s2.players.p1.trashCards = [SNAKE]
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "endTurn" }), "075-e2: エンドステップへ")
    assert(s2.players.p1.hand.includes(SNAKE), "075-e2: 自分のエンドステップに妖蛇を手札回収")

    // e3 (P3): Lv2で「創界神オシリス」のLv2【神技：4】を【神技：3】に変更
    const s3 = game("bs44-075-e3")
    const temple = putNexus(s3, "p1", C075, 0) // Lv1
    const osiris = putGw(s3, "p1", OSIRIS, 3) // 3コア（Lv1）
    const apollon = putGw(s3, "p1", APOLLON, 5)
    assert(grandwalkerSkillCost(s3, "p1", osiris, 4, [2]) === 4, "075-e3: 神殿Lv1では神技4のまま")
    temple.cores = 1 // Lv2
    assert(grandwalkerSkillCost(s3, "p1", osiris, 4, [2]) === 3, "075-e3: 神殿Lv2でオシリスLv2神技4→3")
    assert(grandwalkerSkillCost(s3, "p1", osiris, 2, [1, 2]) === 2, "075-e3(P3負): Lv1･2神技2の必要数は変わらない")
    assert(grandwalkerSkillCost(s3, "p1", apollon, 4, [2]) === 4, "075-e3(P3負): 別名アポローンは不変")
    // アタックステップのフラッシュタイミングを作る
    const att3 = putSpirit(s3, "p1", DINO, 1)
    putSpirit(s3, "p2", DINO, 3)
    s3.phase = "attack"
    ok(handleAction(s3, "p1", { type: "attack", instanceId: att3.instanceId }), "075-e3: アタック宣言")
    ok(handleAction(s3, "p2", { type: "pass" }), "075-e3: 相手フラッシュパス")
    // P3 動かない場面: コア3個（Lv1）ではLv2【神技：4→3】は使えない
    const errLv1 = handleAction(s3, "p1", { type: "activateAbility", instanceId: osiris.instanceId, effectId: "BS44-X08-e3" })
    assert(errLv1 !== null, "075-e3(P3負): コア3個（Lv1）ではLv2神技は使えない")
    // コア4個（Lv2）なら3個払いで起動でき、コア1個残る
    osiris.cores = 4
    ok(handleAction(s3, "p1", { type: "activateAbility", instanceId: osiris.instanceId, effectId: "BS44-X08-e3" }), "075-e3: Lv2で3コア払い起動")
    assert(osiris.cores === 1, `075-e3: コアが4→1（3個払い）になった (actual=${osiris.cores})`)
    destroyNexus(s3, "p1", temple.instanceId)
    assert(grandwalkerSkillCost(s3, "p1", osiris, 4, [2]) === 4, "075-e3: 神殿離場で4に戻る")
}

// 3. BS44-10thX01 断罪ノ滅刃ジャッジメント・ドラゴン・ソード（P4・e2）
{
    // P4 動かない場面1: 軽減で1コストになる召喚はできない（BS43-RV025でコスト2[黄]・黄シンボル1で軽減1コスト）
    const s1 = game("bs44-10thx01-p4-1cost")
    putSpirit(s1, "p1", BRAVE_COST2_MAKER, 1)
    s1.players.p1.hand = [C10X]
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(err1 !== null && err1.includes("2コスト以上"), `10thX01-e1(P4負): 軽減1コスト召喚は拒否される (${err1})`)

    // P4 動かない場面2: コストを支払わない召喚はできない
    assert(summonDenial(s1, { pid: "p1", cardId: C10X, from: "hand", cause: "effect" }) !== null, "10thX01-e1(P4負): コストなし召喚は拒否される")

    // 正常: 2コスト以上支払えば召喚できる（コスト7・軽減赤3+神1=3コスト）
    const s2 = game("bs44-10thx01-ok")
    putSpirit(s2, "p1", DINO, 1)
    putSpirit(s2, "p1", DINO, 1)
    putSpirit(s2, "p1", DINO, 1)
    putGw(s2, "p1", APOLLON, 1)
    s2.players.p1.hand = [C10X]
    ok(handleAction(s2, "p1", { type: "summon", handIndex: 0 }), "10thX01-e1: 3コスト支払いで召喚可")

    // e2: コスト9以上のスピリットと合体アタックで追加ターン予約
    const host = putSpirit(s2, "p1", COST9_SPIRIT, 3)
    const brave = s2.players.p1.field.spirits.find((x) => x.cardId === C10X)!
    attachBrave(s2, "p1", host, brave)
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: host.instanceId }), "10thX01-e2: 合体アタックで追加ターン予約")
    assert((s2.extraTurns ?? []).filter((t) => t.pid === "p1").length >= 1, "10thX01-e2: 追加ターンが予約された")
}

// 4. BS44-CP01 世界幼竜グラン・ロロ・ドラゴン（e1・P5）
{
    // e1: 召喚時3枚オープン→創界神1枚手札→1コスト払ってもう1度
    const s1 = game("bs44-cp01-e1")
    s1.players.p1.deck = [APOLLON, DINO, DINO, OSIRIS, DINO, DINO, DINO, DINO]
    s1.players.p1.hand = [CCP1]
    ok(handleAction(s1, "p1", { type: "summon", handIndex: 0 }), "CP01-e1: 召喚時オープン＋1コスト再発揮")
    assert(s1.players.p1.hand.includes(APOLLON) && s1.players.p1.hand.includes(OSIRIS), "CP01-e1: 2回オープンで創界神2枚回収")

    // e2 (P5): Lv2アタック時【界放：1】で幼き創界神ロロ（メイン限定・ターン1回【神技：3】）を発揮（Q7303）
    const s2 = game("bs44-cp01-e2")
    const cp1 = putSpirit(s2, "p1", CCP1, 3) // Lv2
    const miniLolo = putGw(s2, "p1", MINI_LOLO, 1)
    s2.phase = "attack"
    const reserveBefore = s2.players.p1.reserve
    ok(handleAction(s2, "p1", { type: "attack", instanceId: cp1.instanceId }), "CP01-e2: 界放1でロロの神技3を発揮")
    assert(cp1.cores === 4 && miniLolo.cores === 0, "CP01-e2: コア1個がロロから幼竜へ移動")
    assert(s2.players.p1.reserve === reserveBefore + 1, "CP01-e2: メイン限定の幼き創界神ロロの神技がアタック時に発揮されリザーブ+1")

    // P5 動かない場面1: コア1個取るとLv1になる創界神のLv2【神技】は選べない
    // （オシリス4コア→1個取ると3コアLv1。相手場にスピリット無しなのでLv1･2神技2も不成立、Lv2神技4はLv不足で不成立→界放自体不成立）
    const sNegLv = game("bs44-cp01-e2-neglv")
    const cpNegLv = putSpirit(sNegLv, "p1", CCP1, 3)
    const osiris4 = putGw(sNegLv, "p1", OSIRIS, 4)
    sNegLv.players.p1.trashCards = [SNAKE]
    sNegLv.phase = "attack"
    ok(handleAction(sNegLv, "p1", { type: "attack", instanceId: cpNegLv.instanceId }), "CP01-e2(P5負Lv): アタック")
    assert(osiris4.cores === 4 && cpNegLv.cores === 3, "CP01-e2(P5負Lv): コア1個取るとLv1になるオシリスのLv2神技は選べない")

    // P5 動かない場面2: 使い終わった「ターンに1回」の【神技】は選べない
    const sNegOnce = game("bs44-cp01-e2-negonce")
    const cpNegOnce = putSpirit(sNegOnce, "p1", CCP1, 3)
    const usedLolo = putGw(sNegOnce, "p1", MINI_LOLO, 5)
    ok(handleAction(sNegOnce, "p1", { type: "activateAbility", instanceId: usedLolo.instanceId, effectId: "BS44-CP02-e1" }), "CP01-e2(P5負): メインでロロ神技を使用済み")
    const coresAfterMain = usedLolo.cores
    sNegOnce.phase = "attack"
    ok(handleAction(sNegOnce, "p1", { type: "attack", instanceId: cpNegOnce.instanceId }), "CP01-e2(P5負once): アタック")
    assert(usedLolo.cores === coresAfterMain && cpNegOnce.cores === 3, "CP01-e2(P5負once): 使い終わったターン1回神技は選べない")

    // 対話モード: 創界神2体から片方を選んで【神技】発揮まで再開できる
    const s3 = game("bs44-cp01-e2-int", true)
    const cp1i = putSpirit(s3, "p1", CCP1, 3)
    const gwA = putGw(s3, "p1", APOLLON, 3)
    const gwB = putGw(s3, "p1", MINI_LOLO, 2)
    putSpirit(s3, "p2", DINO, 1)
    s3.phase = "attack"
    ok(handleAction(s3, "p1", { type: "attack", instanceId: cp1i.instanceId }), "CP01-e2対話: アタック")
    let guard = 0
    while (s3.pendingChoice && guard++ < 10) {
        const pc = s3.pendingChoice
        if (pc.kind === "option") {
            const opt = (pc.options ?? []).find((o) => !o.includes("しない") && !o.includes("スキップ")) ?? (pc.options ?? [])[0]!
            ok(handleAction(s3, pc.pid, { type: "resolveChoice", option: opt }), `CP01-e2対話 option ${guard}`)
        } else if (pc.kind === "target") {
            const pick = pc.candidates.includes(gwB.instanceId) ? gwB.instanceId : pc.candidates[0]!
            ok(handleAction(s3, pc.pid, { type: "resolveChoice", instanceId: pick }), `CP01-e2対話 target ${guard}`)
        } else {
            break
        }
    }
    assert(s3.pendingChoice === null, "CP01-e2対話: 全選択が完了した")
    assert(cp1i.cores === 4 && gwA.cores === 3 && gwB.cores === 1, "CP01-e2対話: 選んだ創界神からコア1個移動し神技発揮")
}

// 5. BS44-CP03 ブレイヴアイズ（P6・e2）
{
    // e1 (P6): トラッシュにあるときエンドステップに赤創界神コア2個をボイドへ→手札へ戻る（同名2枚あってもターン1回）
    const s1 = game("bs44-cp03-e1")
    const apollon = putGw(s1, "p1", APOLLON, 4)
    s1.players.p1.trashCards = [CCP3, CCP3]
    s1.phase = "attack"
    ok(handleAction(s1, "p1", { type: "endTurn" }), "CP03-e1: エンドステップへ")
    assert(s1.players.p1.hand.filter((id) => id === CCP3).length === 1, "CP03-e1(P6負): 同名2枚でもターン1回で1枚だけ回収")
    assert(apollon.cores === 2, "CP03-e1: 赤創界神のコア2個がボイドへ")

    // P6 動かない場面: 赤でない創界神のコアでは払えない
    const s1ng = game("bs44-cp03-e1-ng")
    putGw(s1ng, "p1", APOLLON, 1)
    putGw(s1ng, "p1", OSIRIS, 5)
    s1ng.players.p1.trashCards = [CCP3]
    s1ng.phase = "attack"
    ok(handleAction(s1ng, "p1", { type: "endTurn" }), "CP03-e1負: エンドステップへ")
    assert(!s1ng.players.p1.hand.includes(CCP3), "CP03-e1(P6負): 赤でない創界神やコア不足では戻らない")

    // e2: フラッシュ モード1（ブレイヴのBP+無視でBP5000以下全破壊）＆モード2（シンボル2つ以上1体破壊）
    const s2 = game("bs44-cp03-e2-m1")
    const spLow = putSpirit(s2, "p2", DINO, 2) // 素BP3000 + ブレイヴBP+4000 = 7000
    const br = createInstance(BRAVE_BP4, s2.turn, 0)
    attachBrave(s2, "p2", spLow, br)
    const spHigh = putSpirit(s2, "p2", RED_KASHIN, 1) // 素BP7000
    const att2 = putSpirit(s2, "p1", DINO, 1)
    s2.players.p1.hand = [CCP3]
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId }), "CP03-e2: アタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "CP03-e2: 相手パス")
    ok(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }), "CP03-e2: モード1使用")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === spLow.instanceId), "CP03-e2: ブレイヴBP+無視でBP3000(+4000)が破壊された")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === spHigh.instanceId), "CP03-e2: 素BP7000は残る")

    const s2m2 = game("bs44-cp03-e2-m2")
    const doubleSym = putSpirit(s2m2, "p2", "BS04-X13", 1) // 魔龍帝ジークフリード（赤ダブルシンボル）
    const singleSym = putSpirit(s2m2, "p2", DINO, 1) // 赤シンボル1つ（対象外）
    const att2b = putSpirit(s2m2, "p1", DINO, 1)
    s2m2.players.p1.hand = [CCP3]
    s2m2.phase = "attack"
    ok(handleAction(s2m2, "p1", { type: "attack", instanceId: att2b.instanceId }), "CP03-e2m2: アタック")
    ok(handleAction(s2m2, "p2", { type: "pass" }), "CP03-e2m2: 相手パス")
    s2m2.interactiveTargets = true
    ok(handleAction(s2m2, "p1", { type: "castMagic", handIndex: 0 }), "CP03-e2m2: 使用")
    assert(s2m2.pendingChoice?.kind === "option", "CP03-e2m2: モード選択待ち")
    ok(handleAction(s2m2, "p1", { type: "resolveChoice", option: s2m2.pendingChoice!.options![1]! }), "CP03-e2m2: モード2選択")
    assert(!s2m2.players.p2.field.spirits.some((x) => x.instanceId === doubleSym.instanceId), "CP03-e2m2: シンボル2つ以上を破壊")
    assert(s2m2.players.p2.field.spirits.some((x) => x.instanceId === singleSym.instanceId), "CP03-e2m2: シンボル1つは残る")
}

// 6. BS44-RV001 フォボス・ドラグーン（e1・e2・e3）
{
    const s = game("bs44-rv001")
    const fobos = putSpirit(s, "p1", CRV1, 3) // Lv2 (素BP5000)
    const apollon = putGw(s, "p1", APOLLON, 3)
    const enemy = putSpirit(s, "p2", DINO, 1)
    s.players.p1.hand = [SEIKON]
    s.phase = "attack"
    ok(handleAction(s, "p1", { type: "attack", instanceId: fobos.instanceId, targetSpiritInstanceId: enemy.instanceId }), "RV001: 指定アタック")
    assert(s.battle?.directed === true && (s.battle.directedTargetInstanceId === enemy.instanceId || s.battle.blockerInstanceId === enemy.instanceId), "RV001-e2: 相手スピリットを指定アタックした")
    assert(effectiveBp(s, "p1", fobos) === 10000, `RV001-e1: アタック中BP+5000 (actual=${effectiveBp(s, "p1", fobos)})`)
    assert(apollon.cores === 1, "RV001-e3: 赤創界神コア2個をボイドへ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SEIKON), "RV001-e3: 手札の星魂スピリットを1コストで召喚")
}

// 7. BS44-RV007 爆烈十紋刃（P7・e2）
{
    // e1 (P7): 4種同時破壊＋P7動かない場面（Q25568：素BP8000+ブレイヴBP+3000=11000はブレイヴ破壊で下がっても選べない）
    const s = game("bs44-rv007-e1")
    const spLow = putSpirit(s, "p2", DINO, 1) // BP1000
    const spCombined = putSpirit(s, "p2", CXX1, 3) // Lv2素BP8000（コスト5）+ ブレイヴ+3000 = 11000 (>10000)
    const combBrave = createInstance(BRAVE_BP4, s.turn, 0)
    attachBrave(s, "p2", spCombined, combBrave)
    assert(s.players.p2.field.combinedBraves.length === 1 && effectiveBp(s, "p2", spCombined) === 11000, "RV007-e1前提: 合体ブレイヴ装着＆合体時BP11000")
    const ult = putUltimate(s, "p2", ULTIMATE, 1) // BP<=20000
    const nex = putNexus(s, "p2", RED_NEXUS, 0)
    resolveAction(
        s,
        "p1",
        null,
        {
            type: "simultaneous",
            actions: [
                { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 10000 } },
                { type: "destroy", count: 1, filter: { kinds: ["ultimate"], maxBp: 20000 } },
                { type: "removeOneOfAnyType", mode: "destroy", types: ["brave"] },
                { type: "destroy", nexus: "only", count: 1 },
            ],
        },
        undefined,
        ["red"],
        "magic",
        undefined,
        undefined,
        CRV7,
    )
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === spLow.instanceId), "RV007-e1: BP10000以下スピリット破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === spCombined.instanceId), "RV007-e1(P7負/Q25568): 合体中BP11000は破壊されない")
    assert(s.players.p2.field.combinedBraves.length === 0, "RV007-e1: 合体ブレイヴ破壊")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "RV007-e1: BP20000以下アルティメット破壊")
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === nex.instanceId), "RV007-e1: ネクサス破壊")

    // スピリット状態ブレイヴ＋実バースト発動＋e2メイン回収（Q25567: 自身は戻せない）
    const s2 = game("bs44-rv007-burst")
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p1.burst = CRV7
    s2.players.p1.burstSet = true
    s2.players.p1.trashCards = [APOLLON]
    s2.players.p2.hand = [CCP1]
    const spBrave = putSpirit(s2, "p2", BRAVE_BP4, 1)
    ok(handleAction(s2, "p2", { type: "summon", handIndex: 0 }), "RV007-e1: 相手召喚時発揮後にバースト発動")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === spBrave.instanceId), "RV007-e1: スピリット状態ブレイヴも破壊対象")
    assert(s2.players.p1.hand.includes(APOLLON), "RV007-e2: thenPayメイン効果でトラッシュの赤創界神を回収")
    assert(!s2.players.p1.hand.includes(CRV7), "RV007-e2(Q25567): 爆烈十紋刃自身は回収されない")
}

// 8. BS44-RV012 トライアングルバン（e1 モード1・モード2）
{
    const s1 = game("bs44-rv012-m1")
    const oppGw = putGw(s1, "p2", APOLLON, 3)
    const att1 = putSpirit(s1, "p1", DINO, 1)
    s1.players.p1.hand = [CRV12]
    s1.phase = "attack"
    ok(handleAction(s1, "p1", { type: "attack", instanceId: att1.instanceId }), "RV012-m1: アタック")
    ok(handleAction(s1, "p2", { type: "pass" }), "RV012-m1: 相手パス")
    ok(handleAction(s1, "p1", { type: "castMagic", handIndex: 0 }), "RV012-m1: 相手創界神コア1個をボイドへ")
    assert(oppGw.cores === 2, "RV012-m1: 相手創界神コア3→2")

    const s2 = game("bs44-rv012-m2", true)
    s2.players.p2.burst = BURST_COST4
    s2.players.p2.burstSet = true
    const att2 = putSpirit(s2, "p1", DINO, 1)
    s2.players.p1.hand = [CRV12]
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: att2.instanceId }), "RV012-m2: アタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "RV012-m2: 相手パス")
    ok(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }), "RV012-m2: 使用")
    ok(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! }), "RV012-m2: モード2選択")
    assert(s2.pendingChoice?.kind === "option", "RV012-m2: コスト宣言待ち")
    ok(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![4]! }), "RV012-m2: コスト4宣言")
    assert(s2.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule")), "RV012-m2: 指定コストバースト禁止が付与された")
}

// 9. BS44-X02 冥界蛇神アウザール（P8・e2）
{
    // e1 (P8): コア3個以上の相手スピリット全破壊→破壊数ぶん自身か紫創界神にコア置く（対話で振り分け確認）
    const s1 = game("bs44-x02-e1", true)
    const osiris = putGw(s1, "p1", OSIRIS, 1)
    const redGw = putGw(s1, "p1", APOLLON, 1) // 紫でない創界神→候補に入らない
    putSpirit(s1, "p2", DINO, 3)
    putSpirit(s1, "p2", DINO, 4)
    const sp2 = putSpirit(s1, "p2", DINO, 2)
    s1.players.p1.hand = [CX02]
    ok(handleAction(s1, "p1", { type: "summon", handIndex: 0 }), "X02-e1: 召喚")
    const auzar = s1.players.p1.field.spirits.find((x) => x.cardId === CX02)!
    const coresAfterSummon = auzar.cores
    // 神託と同時誘発するので、アウザール自身の召喚時効果を先に選ぶ
    if (s1.pendingChoice?.kind === "option") {
        const idx = (s1.pendingChoice.options ?? []).findIndex((o) => o.includes("アウザール"))
        ok(handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![idx >= 0 ? idx : 0]! }), "X02-e1: 解決順でアウザールを選択")
    }
    assert(s1.pendingChoice?.kind === "target", `X02-e1: 1個目の置き先選択待ち (${s1.pendingChoice?.kind})`)
    assert(!s1.pendingChoice!.candidates.includes(redGw.instanceId), "X02-e1(P8負): 紫でない創界神（アポローン）は候補に入らない")
    ok(handleAction(s1, "p1", { type: "resolveChoice", instanceId: auzar.instanceId }), "X02-e1: 1個目を自身へ")
    assert(s1.pendingChoice?.kind === "target", "X02-e1: 2個目の置き先選択待ち")
    ok(handleAction(s1, "p1", { type: "resolveChoice", instanceId: osiris.instanceId }), "X02-e1: 2個目をオシリスへ")
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]!.instanceId === sp2.instanceId, "X02-e1: コア3個以上のみ破壊")
    assert(auzar.cores === coresAfterSummon + 1 && osiris.cores === 2 && redGw.cores === 1, `X02-e1: 自身+1、紫創界神+1に振り分けられ、赤創界神は不変 (auzar=${auzar.cores}, osiris=${osiris.cores}, red=${redGw.cores})`)

    // 紫創界神がいなくても自身に置ける
    const s1b = game("bs44-x02-e1-nogw")
    putSpirit(s1b, "p2", DINO, 3)
    s1b.players.p1.hand = [CX02]
    ok(handleAction(s1b, "p1", { type: "summon", handIndex: 0 }), "X02-e1: 紫創界神なしでも自身にコア増加")
    const auzarB = s1b.players.p1.field.spirits.find((x) => x.cardId === CX02)!
    assert(auzarB.cores === 2, `X02-e1(P8): 紫創界神なしで自身に+1 (auzar=${auzarB.cores})`)

    // e2: Lv2自分のアタックステップ開始時【界放：3】→妖蛇スピリットすべてに紫シンボル+1
    const s2 = game("bs44-x02-e2")
    const auzar2 = putSpirit(s2, "p1", CX02, 2) // Lv2
    const snake = putSpirit(s2, "p1", SNAKE, 1)
    const nonSnake = putSpirit(s2, "p1", DINO, 1)
    const osiris2 = putGw(s2, "p1", OSIRIS, 3)
    s2.phase = "main"
    ok(handleAction(s2, "p1", { type: "nextPhase" }), "X02-e2: アタックステップ開始時【界放：3】")
    assert(osiris2.cores === 0 && auzar2.cores === 5, "X02-e2: オシリスからコア3個移動")
    assert(combinedSpiritSymbolColors(s2, "p1", snake).filter((c) => c === "purple").length === 2, "X02-e2: 妖蛇に紫シンボル+1")
    assert(combinedSpiritSymbolColors(s2, "p1", nonSnake).filter((c) => c === "purple").length === 0, "X02-e2: 妖蛇以外には追加されない")
}

// 10. BS44-XX01 世界龍グラン・ロロ・ドラゴン（e1・e2）
{
    // e1: 召喚時、手札の同名以外の界渡/化神スピリット1枚を1コスト支払って召喚
    const s1 = game("bs44-xx01-e1")
    s1.players.p1.hand = [CXX1, RED_KAIWATARI, CXX1]
    ok(handleAction(s1, "p1", { type: "summon", handIndex: 0 }), "XX01-e1: 召喚時1コスト召喚")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === RED_KAIWATARI), "XX01-e1: 界渡スピリットを1コストで召喚")
    assert(s1.players.p1.field.spirits.filter((x) => x.cardId === CXX1).length === 1, "XX01-e1: 同名カードは召喚されない")

    // e2: Lv2アタック時【界放：2】で創界神のコア2個を自身に置くことで同名以外の自スピリット全回復
    const s2 = game("bs44-xx01-e2")
    const xx1 = putSpirit(s2, "p1", CXX1, 3) // Lv2
    const xx2 = putSpirit(s2, "p1", CXX1, 1)
    const ally = putSpirit(s2, "p1", DINO, 1)
    xx2.isRested = true
    ally.isRested = true
    const apollon = putGw(s2, "p1", APOLLON, 2)
    s2.phase = "attack"
    ok(handleAction(s2, "p1", { type: "attack", instanceId: xx1.instanceId }), "XX01-e2: アタック時【界放：2】")
    assert(apollon.cores === 0 && xx1.cores === 5, "XX01-e2: 創界神からコア2個移動")
    assert(!ally.isRested, "XX01-e2: 同名以外の味方スピリットが回復")
    assert(xx1.isRested && xx2.isRested, "XX01-e2: 自身と同名スピリットは回復しない")
}

console.log("✅ part2030: BS44-u12 全10枚・P1〜P8 のスモークテスト通過")
