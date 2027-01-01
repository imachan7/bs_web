// smoke パート2410（SD5558 u09：F5558-10・F5558-11・F5558-22 と SD56-RV010・SD56-X02・SD58-X03）
import {
    assert,
    act,
    createGame,
    declareBlock,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, EffectAction } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import {
    attackStepEndBlockedByEffect,
    isBurstSetDiscardImmune,
    isTrashCardProtected,
    trashCardEffectsDisabled,
    instanceSymbolCount,
} from "../../shared/rules"
import { resistanceAgainst } from "../../server/src/logic/EffectModules"

const RV010 = "SD56-RV010" // 甲竜封絶破（白・マジック・コスト5）
const X02 = "SD56-X02" // 爆氷の覇王ロード・ドラゴン・グレイザーX（白・スピリット・コスト8）
const X03 = "SD58-X03" // ［スクールバンド］ノア・フルール「Vo/Gt」（黄・スピリット・コスト7）

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・赤シンボル）
const BLUE_SP = "BS03-071" // 戦闘獣ブルトップ（青・スピリット・青シンボル）
const SUMMON_SP = "BS01-030" // グリプ・ハンズ（紫・召喚時ドロー）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const GW_APOLLON = "BS44-X07" // 創界神アポローン（創界神ネクサス・起幻なし）
const OTHER_FLEUR = "BSC16-009" // ノア・フルール（黄・スピリット・カード名に「フルール」を含む）
const END_ATK_MAGIC = "SD06-016" // 絶甲氷盾（フラッシュでバトル終了後アタックステップ終了）
const PROTECTOR_NEXUS = "SD56-RV007" // 英雄皇の御盾（Lv2・自分のバーストセット中、覇皇のネクサス/創界神は破壊されない）
const GW_HAJIME = "SD56-CP01" // 覇王 陽昇 ハジメ（創界神・覇皇・起幻なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RV010).name === "甲竜封絶破" && getCard(RV010).type === "magic", "RV010確認")
    assert(getCard(X02).name === "爆氷の覇王ロード・ドラゴン・グレイザーX" && getCard(X02).type === "spirit", "X02確認")
    assert(getCard(X03).name === "［スクールバンド］ノア・フルール「Vo/Gt」" && getCard(X03).type === "spirit", "X03確認")
    assert((getCard(X03).team ?? []).includes("シャイニーハーツ"), "X03-1: 【チーム：シャイニーハーツ】")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).colors.includes("red"), "VANILLA確認")
    assert(getCard(BLUE_SP).name === "戦闘獣ブルトップ" && getCard(BLUE_SP).colors.includes("blue"), "BLUE_SP確認")
    assert(getCard(SUMMON_SP).name === "グリプ・ハンズ", "SUMMON_SP確認")
    assert(getCard(ULT).type === "ultimate", "ULT確認")
    assert(getCard(GW_APOLLON).nexusKind === "grandwalker" && !getCard(GW_APOLLON).family.includes("起幻"), "GW_APOLLON確認")
    assert(getCard(OTHER_FLEUR).type === "spirit" && getCard(OTHER_FLEUR).name.includes("フルール"), "OTHER_FLEUR確認")
    assert(getCard(END_ATK_MAGIC).name === "絶甲氷盾", "END_ATK_MAGIC確認")
    assert(getCard(PROTECTOR_NEXUS).name === "英雄皇の御盾" && getCard(PROTECTOR_NEXUS).type === "nexus", "PROTECTOR_NEXUS確認")
    assert(getCard(GW_HAJIME).nexusKind === "grandwalker" && getCard(GW_HAJIME).family.includes("覇皇") && !getCard(GW_HAJIME).family.includes("起幻"), "GW_HAJIME確認")
}

// 系統：「起幻」を持つ創界神ネクサス（テスト用仮登録）
const TEST_GW_KIGEN = "TEST-P2410-GW-KIGEN"
const baseGw = getCard(GW_APOLLON)
const testKigenGw: CardData = {
    ...baseGw,
    cardId: TEST_GW_KIGEN,
    name: "テスト起幻創界神",
    colors: ["red"],
    family: ["創界神", "起幻"],
    effect: "",
    effects: [],
}
CARD_DB.set(TEST_GW_KIGEN, testKigenGw)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.spirits = []
    s.players.p2.field.ultimates = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.burst = null
    s.players.p1.burstSet = false
    s.players.p2.burst = null
    s.players.p2.burstSet = false
    return s
}

function chooseOption(s: GameState, pid: PlayerId, matcher: (opt: string) => boolean, label: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === pid && pc.kind === "option", `${label}: option待ちが出ている`)
    const opt = (pc!.options ?? []).find(matcher)
    assert(opt !== undefined, `${label}: 選択肢が見つかる（実=${JSON.stringify(pc!.options)}）`)
    const err = act(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `${label}: 選択が通る（err=${err}）`)
}

function passFlash(s: GameState): void {
    const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
    const atk: PlayerId = s.turnPlayer
    assert(act(s, def, { type: "pass" }) === null, "フラッシュパス(防御側)")
    assert(act(s, atk, { type: "pass" }) === null, "フラッシュパス(攻撃側)")
}

try {
    console.log("=== 1. SD56-RV010-e1: セット中のバーストは相手によって破棄されない ===")
    {
        const s = game("rv010-e1")
        placeBurst(s, "p1", RV010)
        assert(isBurstSetDiscardImmune(s, "p1", RV010), "RV010-e1: 相手からのバースト破棄耐性がある")
        resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent" })
        assert(s.players.p1.burst === RV010 && s.players.p1.burstSet === true, "RV010-e1: 相手のバースト破棄効果で破棄されない")
    }

    console.log("=== 2. SD56-RV010-e2/e3（F5558-10）: バースト発動→デッキ下戻し＋起幻なし創界神破壊＋相手トラッシュ無効化＋フラッシュ発揮 ===")
    {
        const s = game("rv010-e2", true)
        s.turnPlayer = "p2"
        s.phase = "main"
        placeBurst(s, "p1", RV010)
        const p1Rested = putOnField(s, "p1", VANILLA, 1)
        p1Rested.isRested = true
        putOnField(s, "p2", GW_APOLLON, 2)
        putOnField(s, "p2", TEST_GW_KIGEN, 2)
        s.players.p2.hand = [SUMMON_SP]

        // 相手が召喚時効果持ちスピリットを召喚→バースト発動確認
        assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2が召喚時効果持ちスピリットを召喚")
        chooseOption(s, "p1", (o) => o.includes("発動"), "RV010バースト発動")

        // removeOneOfAnyType で対象が1つ（グリプ・ハンズ）または選択待ち
        if (s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target") {
            const tid = s.pendingChoice.candidates![0]!
            assert(act(s, "p1", { type: "resolveChoice", instanceId: tid }) === null, "デッキ下戻し対象を選択")
        }
        // その後コストを支払うことでフラッシュ効果を発揮する
        chooseOption(s, "p1", (o) => o.includes("発動"), "フラッシュ効果を発揮する")
        if (s.pendingChoice !== null && s.pendingChoice.pid === "p1" && s.pendingChoice.kind === "target") {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: p1Rested.instanceId }) === null, "回復対象を選択")
        }

        assert(s.pendingChoice === null, "pendingChoiceが残っていない")
        // 相手のスピリットがデッキ下に戻り、起幻なしの創界神は破壊され、起幻持ち創界神は残る
        assert(s.players.p2.field.spirits.length === 0, "相手スピリットがデッキの下に戻った")
        assert(s.players.p2.field.grandwalkers.length === 1 && s.players.p2.field.grandwalkers[0]!.cardId === TEST_GW_KIGEN, "起幻持ち創界神は破壊されず残る")
        assert(s.players.p2.trashCards.includes(GW_APOLLON), "起幻なし創界神が相手トラッシュにある")
        assert(!p1Rested.isRested, "フラッシュ効果で自分のスピリットが回復した")

        // F5558-10 動く：相手トラッシュの起幻なし創界神カードは他の効果を受けず、効果も使えない
        assert(isTrashCardProtected(GW_APOLLON, s, "p2", "p2", null), "F5558-10: 相手トラッシュの起幻なし創界神は相手自身の効果を受けない")
        assert(isTrashCardProtected(GW_APOLLON, s, "p2", "p1", VANILLA), "F5558-10: 相手トラッシュの起幻なし創界神は他カードの効果も受けない")
        assert(trashCardEffectsDisabled(s, GW_APOLLON, "p2"), "F5558-10: 相手トラッシュの起幻なし創界神は効果を使えない")

        // 実際にトラッシュ回収効果を使っても回収できない
        const p2HandBefore = s.players.p2.hand.length
        resolveAction(s, "p2", null, {
            type: "moveCards",
            from: "trash",
            dest: "hand",
            count: 1,
            pick: { cardType: "nexus", nexusKind: "grandwalker" },
        })
        assert(s.players.p2.hand.length === p2HandBefore && s.players.p2.trashCards.includes(GW_APOLLON), "F5558-10: トラッシュ回収効果で起幻なし創界神は回収できない")

        // F5558-10 動かない：起幻を持つ創界神ネクサスカードは対象外
        s.players.p2.trashCards.push(TEST_GW_KIGEN)
        assert(!isTrashCardProtected(TEST_GW_KIGEN, s, "p2", "p2", null), "F5558-10: 起幻持ち創界神は効果を受けない対象外")
        assert(!trashCardEffectsDisabled(s, TEST_GW_KIGEN, "p2"), "F5558-10: 起幻持ち創界神は効果使用不可の対象外")
        resolveAction(s, "p2", null, {
            type: "moveCards",
            from: "trash",
            dest: "hand",
            count: 1,
            pick: { cardType: "nexus", nexusKind: "grandwalker" },
        })
        assert(s.players.p2.hand.includes(TEST_GW_KIGEN), "F5558-10: 起幻持ち創界神はトラッシュから回収できる")

        // F5558-10 動かない：この効果自身（甲竜封絶破）は例外／自分のトラッシュは対象外
        assert(!isTrashCardProtected(GW_APOLLON, s, "p2", "p1", RV010), "F5558-10: 甲竜封絶破自身の効果は例外")
        assert(!isTrashCardProtected(GW_APOLLON, s, "p1", "p1", null), "F5558-10: 自分のトラッシュの創界神は対象外")
        assert(!trashCardEffectsDisabled(s, GW_APOLLON, "p1"), "F5558-10: 自分のトラッシュの創界神は効果使用不可の対象外")
        assert(!isTrashCardProtected(VANILLA, s, "p2", "p2", null), "F5558-10: 創界神以外のカードは対象外")
    }

    console.log("=== 3. SD56-RV010-e3: 手札からフラッシュ使用でスピリット回復 ===")
    {
        const s = game("rv010-e3")
        const sp = putOnField(s, "p1", VANILLA, 1)
        sp.isRested = true
        s.players.p1.hand = [RV010]
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV010をフラッシュ使用")
        assert(!sp.isRested, "RV010-e3: スピリットが回復した")
    }

    console.log("=== 4. SD56-X02-e1: ライフ減少後バースト→スピリット1体とアルティメット1体をデッキ下に戻し無償召喚 ===")
    {
        const s = game("x02-e1")
        placeBurst(s, "p1", X02)
        const oppSp = putOnField(s, "p2", VANILLA, 1)
        const oppUlt = putOnField(s, "p2", ULT, 3)
        resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "X02-e1: 相手スピリットがデッキ下に戻った")
        assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "X02-e1: 相手アルティメットがデッキ下に戻った")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === X02), "X02-e1: 効果発揮後にX02が無償召喚された")
    }

    console.log("=== 5. SD56-X02-e2（F5558-11・Q17250）: 【超重装甲：∞】相手フィールドのシンボル色の効果を受けない ===")
    {
        const s = game("x02-e2")
        const x02 = putOnField(s, "p1", X02, 1) // Lv1
        const oppRed = putOnField(s, "p2", VANILLA, 1) // 赤シンボル

        // Q17250: 【超重装甲】であり、【装甲】【重装甲】【超装甲】としては扱わない
        assert(spiritHasKeyword(s, "p1", x02, "superHeavyArmor"), "X02-e2: superHeavyArmorを持つ")
        assert(!spiritHasKeyword(s, "p1", x02, "armor"), "Q17250: 【装甲】としては扱わない")
        assert(!spiritHasKeyword(s, "p1", x02, "heavyArmor"), "Q17250: 【重装甲】としては扱わない")
        assert(!spiritHasKeyword(s, "p1", x02, "superArmor"), "Q17250: 【超装甲】としては扱わない")

        // 動く：相手に赤シンボルがあるので、赤の相手効果（マジック・スピリット等）を受けない
        const redRes = resistanceAgainst(s, "p1", x02, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
        assert(redRes !== null && redRes.label.includes("超重装甲"), "F5558-11: 相手フィールドの赤シンボルにより赤の相手効果を受けない")

        // 動かない：相手フィールドに青シンボルが無いので、青の相手効果は受ける
        const blueResBefore = resistanceAgainst(s, "p1", x02, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["blue"] })
        assert(blueResBefore === null, "F5558-11: 相手フィールドに無い青の相手効果は受ける")

        // 動的追従：相手に青シンボルが増えると青も防ぎ、赤シンボルがいなくなると赤を防がなくなる
        putOnField(s, "p2", BLUE_SP, 1)
        const blueResAfter = resistanceAgainst(s, "p1", x02, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["blue"] })
        assert(blueResAfter !== null, "F5558-11: 相手に青シンボルが出たら青の効果も受けない")
        s.players.p2.field.spirits = s.players.p2.field.spirits.filter((sp) => sp.instanceId !== oppRed.instanceId)
        const redResAfter = resistanceAgainst(s, "p1", x02, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["red"] })
        assert(redResAfter === null, "F5558-11: 相手から赤シンボルが消えたら赤の効果を受ける")
    }

    console.log("=== 6. SD56-X02-e3/e4: Lv2･Lv3 アタック/ブロック時に相手スピリット1体をデッキの下に戻す ===")
    {
        // アタック時（Lv2）
        const s1 = game("x02-e3")
        const x02 = putOnField(s1, "p1", X02, 3) // Lv2
        const opp = putOnField(s1, "p2", VANILLA, 1)
        s1.phase = "attack"
        assert(act(s1, "p1", { type: "attack", instanceId: x02.instanceId }) === null, "X02がアタック")
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "X02-e3: アタック時に相手スピリットをデッキ下に戻す")

        // ブロック時（Lv2）
        const s2 = game("x02-e4")
        s2.turnPlayer = "p2"
        s2.phase = "attack"
        const x02b = putOnField(s2, "p1", X02, 3) // Lv2
        const attacker = putOnField(s2, "p2", VANILLA, 1)
        const oppOther = putOnField(s2, "p2", BLUE_SP, 1)
        assert(act(s2, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック")
        passFlash(s2)
        assert(declareBlock(s2, "p1", x02b.instanceId) === null, "X02がブロック")
        assert(s2.players.p2.field.spirits.length === 1, "X02-e4: ブロック時に相手スピリット1体をデッキ下に戻す")
        assert(oppOther.instanceId !== "" && attacker.instanceId !== "", "確認")
    }

    console.log("=== 7. SD58-X03-e1/e2（Q17315）: フルールがアタックしたら黄シンボル+1＆相手は効果でアタックステップ終了不可 ===")
    {
        // 動く：「フルール」がアタック
        const s = game("x03-e1-e2")
        putOnField(s, "p1", X03, 1) // Lv1
        const fleur = putOnField(s, "p1", OTHER_FLEUR, 1)
        const baseSym = instanceSymbolCount(fleur)
        s.phase = "attack"
        assert(act(s, "p1", { type: "attack", instanceId: fleur.instanceId }) === null, "フルールがアタック")
        assert(instanceSymbolCount(fleur) === baseSym + 1, "X03-e1: フルールの黄シンボルが+1される")
        assert(attackStepEndBlockedByEffect(s, "p2") === true, "X03-e2/Q17315: 相手は効果でアタックステップを終了できない")

        // 動かない：「フルール」でないスピリットがアタック
        const s2 = game("x03-non-fleur")
        putOnField(s2, "p1", X03, 1)
        const nonFleur = putOnField(s2, "p1", VANILLA, 1)
        const baseSym2 = instanceSymbolCount(nonFleur)
        s2.phase = "attack"
        assert(act(s2, "p1", { type: "attack", instanceId: nonFleur.instanceId }) === null, "非フルールがアタック")
        assert(instanceSymbolCount(nonFleur) === baseSym2, "X03-e1: フルール以外はシンボルが増えない")
        assert(attackStepEndBlockedByEffect(s2, "p2") === false, "X03-e2: フルール以外のアタックではアタックステップ終了を止めない")
    }

    console.log("=== 8. SD58-X03-e3（F5558-22・Q17316）: Lv2･Lv3アタック時にターン1回回復＆ブロックされたらシンボル数だけライフ減少（2回目は両方不可） ===")
    {
        const s = game("x03-e3")
        const x03 = putOnField(s, "p1", X03, 3) // Lv2 (BP11000)
        const blocker1 = putOnField(s, "p2", VANILLA, 1) // BP1000
        const blocker2 = putOnField(s, "p2", BLUE_SP, 1) // BP2000
        s.phase = "attack"
        const lifeBefore = s.players.p2.life
        const reserveBefore = s.players.p2.reserve

        // 1回目のアタック：回復し、黄シンボル+1（合計2）状態でブロックされる→相手ライフ2個リザーブへ
        assert(act(s, "p1", { type: "attack", instanceId: x03.instanceId }) === null, "X03の1回目アタック")
        assert(x03.isRested === false, "X03-e3: 1回目アタック時に回復する")
        assert(instanceSymbolCount(x03) === 2, "X03-e1: 自身も「フルール」なのでシンボルが2になる")
        passFlash(s)
        assert(declareBlock(s, "p2", blocker1.instanceId) === null, "p2が1回目アタックをブロック")
        assert(s.players.p2.life === lifeBefore - 2, `X03-e3: ブロックされたときシンボル数(2)だけ相手ライフが減る（実=${s.players.p2.life}）`)
        assert(s.players.p2.reserve === reserveBefore + 2, "X03-e3: 減ったライフのコアが相手リザーブに置かれる")
        passFlash(s)

        // 2回目のアタック（同じターン）：Q17316 回復もブロック時のライフ減少も起きない
        assert(s.battle === null, "1回目のバトルが終了している")
        assert(x03.isRested === false, "X03は回復状態なので2回目アタックできる")
        const lifeBefore2 = s.players.p2.life
        assert(act(s, "p1", { type: "attack", instanceId: x03.instanceId }) === null, "X03の2回目アタック")
        assert(x03.isRested === true, "Q17316: 同じターンの2回目アタックでは回復しない")
        passFlash(s)
        assert(declareBlock(s, "p2", blocker2.instanceId) === null, "p2が2回目アタックをブロック")
        assert(s.players.p2.life === lifeBefore2, `Q17316: 同じターンの2回目アタックでブロックされてもライフは減らない（実=${s.players.p2.life}）`)
        passFlash(s)

        // 次の自分のターンになれば再び使える
        endTurn(s)
        endTurn(s)
        s.phase = "attack"
        const blocker3 = putOnField(s, "p2", VANILLA, 1)
        const lifeBefore3 = s.players.p2.life
        assert(act(s, "p1", { type: "attack", instanceId: x03.instanceId }) === null, "次ターンのX03アタック")
        assert(x03.isRested === false, "次ターンは再び回復する")
        passFlash(s)
        assert(declareBlock(s, "p2", blocker3.instanceId) === null, "次ターンにブロック")
        assert(s.players.p2.life === lifeBefore3 - 2, "次ターンは再びブロック時ライフ減少が発揮する")
    }


    console.log("=== 9. SD56-RV010-e2 同時指定: 片方しか対象がいなくてももう片方は解決する／守るネクサスを戻しても創界神は破壊できない ===")
    {
        const burstAction = (getCard(RV010).effects.find((e) => e.id === "SD56-RV010-e2") as { action: EffectAction }).action
        const fireBurst = (s: GameState) =>
            resolveAction(s, "p1", null, burstAction, undefined, ["white"], "magic", undefined, undefined, RV010)

        // 戻す対象だけ（起幻なし創界神がいない）: 戻しと「このゲームの間〜」は解決する
        const s1 = game("rv010-return-only")
        const onlySpirit = putOnField(s1, "p2", VANILLA, 1)
        putOnField(s1, "p2", TEST_GW_KIGEN, 2)
        fireBurst(s1)
        assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === onlySpirit.instanceId), "RV010同時: 創界神を破壊できなくても戻しは解決する")
        assert(s1.players.p2.field.grandwalkers.length === 1, "RV010同時: 起幻持ち創界神は残る")
        s1.players.p2.trashCards.push(GW_APOLLON)
        assert(trashCardEffectsDisabled(s1, GW_APOLLON, "p2"), "RV010同時: 片方だけでも「このゲームの間〜」は付く")

        // 破壊する創界神だけ（戻す対象がいない）: 破壊と「このゲームの間〜」は解決する
        const s2 = game("rv010-destroy-only")
        putOnField(s2, "p2", GW_APOLLON, 2)
        fireBurst(s2)
        assert(s2.players.p2.field.grandwalkers.length === 0 && s2.players.p2.trashCards.includes(GW_APOLLON), "RV010同時: 戻す対象がいなくても創界神破壊は解決する")
        assert(trashCardEffectsDisabled(s2, GW_APOLLON, "p2"), "RV010同時: 破壊だけでも「このゲームの間〜」は付く")

        // 戻すネクサスが創界神を「破壊されない」で守っている: 同時なので破壊できない
        // （逐次で先に戻すと守りが消えて破壊できてしまう場面）
        const s3 = game("rv010-protector", true)
        const protector = putOnField(s3, "p2", PROTECTOR_NEXUS, 1) // Lv2
        putOnField(s3, "p2", GW_HAJIME, 2)
        placeBurst(s3, "p2", VANILLA)
        fireBurst(s3)
        // 戻し候補は御盾だけ（創界神は戻し候補に入らない）ので選択なしで確定し、破壊候補は守られて0
        assert(s3.pendingChoice === null, "RV010同時: 候補が確定するので選択待ちにならない")
        assert(!s3.players.p2.field.nexuses.some((x) => x.instanceId === protector.instanceId), "RV010同時: 守っていたネクサス自体はデッキの下に戻る")
        assert(s3.players.p2.deck[s3.players.p2.deck.length - 1] === PROTECTOR_NEXUS, "RV010同時: 御盾がデッキの一番下にある")
        assert(s3.players.p2.field.grandwalkers.some((x) => x.cardId === GW_HAJIME), "RV010同時: 同時指定の時点では守られていたので創界神は破壊されない")
        assert(!s3.players.p2.trashCards.includes(GW_HAJIME), "RV010同時: 創界神はトラッシュに行っていない")
    }

    console.log("すべてのチェックに合格しました 🎉（part2410）")
} finally {
    CARD_DB.delete(TEST_GW_KIGEN)
}
