// smoke パート2258（BS50-036、BS51-040・063・030 と 部品 F50-8・F51-17・F51-24・F51-13）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GRANTBEAT = "BS50-036" // 槍騎士グラントビート（緑・コスト9・緑6軽減・殻人）
const BEINREICH = "BS51-040" // 槍騎士バインライヒ（緑・コスト4・天渡/殻人）
const SHAMI = "BS51-063" // 三味ちょうろう（黄・コスト3・妖戒）
const DESTUNEL = "BS51-030" // 冥府巨人デストゥネル（紫・コスト8・天渡/無魔）

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANILLA_GREEN = "BS01-051" // フライングミラージュ（緑・コスト1・殻虫・非殻人）
const KAKUJIN_A = "BS51-039" // 蜂弓騎士クロアナ・ワスプ・A（緑・コスト4・殻人）
const DARWIN = "BS51-045" // 筆頭騎士ダーウィン（緑・コスト6・天渡/殻人・アタック開始時 pay 破棄）
const BUGS_REBIRTH = "BS49-091" // バグズリバース（緑マジック・メインで手札全破棄）
const YOKAI_NO_SHIRABE = "BS51-091" // 妖戒ノ調（黄マジック）
const HITOTSUME = "BS31-049" // 一つ目ボーズ（黄・コスト0・妖戒・破壊時で他の妖戒1体回復）
const BAROQUE = "BS51-RV003" // 冥府三巨頭バロック・ボルドー（紫・コスト8）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRANTBEAT).name === "槍騎士グラントビート" && getCard(GRANTBEAT).cost === 9, "BS50-036確認")
    assert(getCard(BEINREICH).name === "槍騎士バインライヒ" && getCard(BEINREICH).cost === 4, "BS51-040確認")
    assert(getCard(SHAMI).name === "三味ちょうろう" && getCard(SHAMI).cost === 3, "BS51-063確認")
    assert(getCard(DESTUNEL).name === "冥府巨人デストゥネル" && getCard(DESTUNEL).cost === 8, "BS51-030確認")
    assert(getCard(VANILLA_GREEN).name === "フライングミラージュ" && !getCard(VANILLA_GREEN).family.includes("殻人"), "非殻人緑確認")
    assert(getCard(BUGS_REBIRTH).name === "バグズリバース", "バグズリバース確認")
    assert(getCard(YOKAI_NO_SHIRABE).name === "妖戒ノ調", "妖戒ノ調確認")
    assert(getCard(HITOTSUME).name === "一つ目ボーズ" && getCard(HITOTSUME).family.includes("妖戒"), "一つ目ボーズ確認")
    assert(getCard(BAROQUE).name === "冥府三巨頭バロック・ボルドー", "バロック・ボルドー確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA_RED)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS50-036（F50-8: 召喚時に自分の殻人スピリットすべてに緑シンボル+1） ===")
{
    // 1-a. 殻人2体 → 緑が2つ増えて計4軽減（コスト9 - 4 = 5）で手札から召喚できる
    const s = game("036-kakujin2")
    put(s, "p1", KAKUJIN_A, 1)
    put(s, "p1", BEINREICH, 1)
    assert(effectiveCost(s, "p1", getCard(GRANTBEAT)) === 5, `殻人2体ならコスト5（実際:${effectiveCost(s, "p1", getCard(GRANTBEAT))}）`)
    // 手札以外からの召喚（fromHand = false）では増えない（9 - 2 = 7）
    assert(
        effectiveCost(s, "p1", getCard(GRANTBEAT), false, [], false, false) === 7,
        "手札以外からの召喚ではシンボルは増えない（コスト7）",
    )
    // 実際に手札から召喚して5コア消費される
    s.players.p1.hand = [GRANTBEAT]
    s.players.p1.reserve = 6 // 5コア支払い + 1コア配置
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS50-036召喚エラーなし: ${err}`)
    assert(s.players.p1.trashCores === 5, `実際に5コア消費（実際:${s.players.p1.trashCores}）`)

    // 1-b. 殻人でない緑スピリットには増えない
    const s2 = game("036-non-kakujin")
    put(s2, "p1", VANILLA_GREEN, 1)
    put(s2, "p1", VANILLA_GREEN, 1)
    assert(effectiveCost(s2, "p1", getCard(GRANTBEAT)) === 7, "非殻人2体では増えずコスト7")

    // 1-c. 別のカードの召喚では増えない
    const s3 = game("036-other-card")
    put(s3, "p1", KAKUJIN_A, 1)
    assert(effectiveCost(s3, "p1", getCard(DARWIN)) === 5, "別カード(コスト6・緑3軽減)の召喚では増えずコスト5")

    // 1-d. 殻人が別のシンボル固定を受けているときは増えない
    const s4 = game("036-symbol-fix")
    const k1 = put(s4, "p1", KAKUJIN_A, 1)
    put(s4, "p1", BEINREICH, 1)
    k1.timedSymbolsOverride = ["green"]
    assert(
        effectiveCost(s4, "p1", getCard(GRANTBEAT)) === 6,
        `シンボル固定された1体は増えずコスト6（実際:${effectiveCost(s4, "p1", getCard(GRANTBEAT))}）`,
    )
}

console.log("=== 2. BS51-040（F51-17: 手札破棄を破棄したものとして手元に置く + e2） ===")
{
    // 2-a. バグズリバースで手札2枚破棄 → 2枚とも手元へ & 「殻人を破棄したとき」のドローも出る & 2回目は効かない
    const s = game("040-bugs")
    put(s, "p1", BEINREICH, 1)
    s.players.p1.hand = [BUGS_REBIRTH, KAKUJIN_A, VANILLA_RED] // 使用後、残り2枚を破棄
    s.players.p2.hand = [VANILLA_RED, VANILLA_RED] // 相手手札2枚 → 2枚ドロー
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err === null, `バグズリバース使用成功: ${err}`)
    assert(s.players.p1.tegamoto.length === 2 && s.players.p1.tegamoto.includes(KAKUJIN_A) && s.players.p1.tegamoto.includes(VANILLA_RED), "2枚とも手元に置かれた")
    assert(!s.players.p1.trashCards.includes(KAKUJIN_A) && !s.players.p1.trashCards.includes(VANILLA_RED), "トラッシュには置かれていない")
    assert(s.players.p1.hand.length === 2, `破棄したものとして扱い2枚ドロー（実際:${s.players.p1.hand.length}）`)

    // 同じゲーム中に2回目のバグズリバース → 2回目は手元に置かれない（トラッシュへ）
    s.players.p1.hand = [BUGS_REBIRTH, VANILLA_GREEN, VANILLA_RED]
    const err2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err2 === null, `2回目バグズリバース成功: ${err2}`)
    assert(s.players.p1.tegamoto.length === 2, "2回目は手元に増えない（ゲーム中1回）")
    assert(s.players.p1.trashCards.includes(VANILLA_GREEN) && s.players.p1.trashCards.includes(VANILLA_RED), "2回目は通常通りトラッシュへ")

    // 2-b. 殻人スピリット（BS51-045 ダーウィン）の「残りの手札すべてを破棄することで3枚ドロー」(pay) でも出る
    const s2 = game("040-darwin-pay")
    put(s2, "p1", BEINREICH, 1)
    put(s2, "p1", DARWIN, 1)
    s2.players.p1.hand = [KAKUJIN_A, VANILLA_RED, VANILLA_GREEN] // KAKUJIN_Aを1コスト召喚→残り2枚を破棄
    handleAction(s2, "p1", { type: "nextPhase" }) // attack step 開始でダーウィン発火
    assert(s2.players.p1.tegamoto.length === 2 && s2.players.p1.tegamoto.includes(VANILLA_RED) && s2.players.p1.tegamoto.includes(VANILLA_GREEN), "ダーウィンpayの破棄2枚とも手元へ")
    assert(s2.players.p1.hand.length === 3, `破棄することで3枚ドローも出た（実際:${s2.players.p1.hand.length}）`)

    // 2-c. 相手の効果での破棄・ほかのカードでの破棄では聞かない（interactiveTargets: true で確認）
    const s3 = game("040-non-match", true)
    put(s3, "p1", BEINREICH, 1)
    s3.players.p1.hand = [VANILLA_RED]
    resolveAction(s3, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1, random: true })
    assert(s3.pendingChoice === null, "相手の効果での破棄では聞かない")
    assert(s3.players.p1.tegamoto.length === 0 && s3.players.p1.trashCards.includes(VANILLA_RED), "通常通りトラッシュへ")

    const nonKakujin = put(s3, "p1", VANILLA_GREEN, 1)
    s3.players.p1.hand = [VANILLA_RED]
    s3.currentEffectSource = { pid: "p1", cardId: VANILLA_GREEN, instanceId: nonKakujin.instanceId }
    resolveAction(s3, "p1", nonKakujin, { type: "discard", from: "hand", side: "own", count: 1, random: true })
    delete s3.currentEffectSource
    assert(s3.pendingChoice === null, "非殻人スピリットの効果での破棄では聞かない")
    assert(s3.players.p1.tegamoto.length === 0, "手元には置かれない")

    // 2-d. 対話モード（interactiveTargets: true）での確認・断る→2回目で受ける
    const s4 = game("040-interactive", true)
    put(s4, "p1", BEINREICH, 1)
    s4.players.p1.hand = [BUGS_REBIRTH, KAKUJIN_A, VANILLA_RED]
    s4.players.p2.hand = [VANILLA_RED]
    const errInt = handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(errInt === null, `対話モード起動エラーなし: ${errInt}`)
    assert(s4.pendingChoice?.kind === "option" && (s4.pendingChoice.options ?? []).includes("手元に置く"), `option確認で止まる（実際:${s4.pendingChoice?.kind}）`)
    const errDec = handleAction(s4, "p1", { type: "resolveChoice" })
    assert(errDec === null, `断る応答エラーなし: ${errDec}`)
    assert(s4.players.p1.tegamoto.length === 0 && s4.players.p1.trashCards.includes(KAKUJIN_A), "断るとトラッシュへ")
    assert(!(s4.players.p1.usedOncePerGameNames ?? []).includes("槍騎士バインライヒ"), "断ったときはゲーム中1回を消費しない")

    s4.players.p1.hand = [BUGS_REBIRTH, KAKUJIN_A, VANILLA_GREEN]
    handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s4.pendingChoice?.kind === "option", "断った後なら再度聞かれる")
    const errAcc = handleAction(s4, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(errAcc === null, `受ける応答エラーなし: ${errAcc}`)
    assert(s4.pendingChoice === null, "処理完了してpendingChoice解消")
    assert(s4.players.p1.tegamoto.length === 2 && s4.players.p1.tegamoto.includes(KAKUJIN_A) && s4.players.p1.tegamoto.includes(VANILLA_GREEN), "受けると2枚とも手元へ")

    // 2-e. BS51-040-e2（Lv2アタック時：手元の天渡を持つ緑のカード1枚を手札に戻す）
    const s5 = game("040-e2")
    const b = put(s5, "p1", BEINREICH, 3) // Lv2
    s5.players.p1.tegamoto = [VANILLA_RED, DARWIN] // DARWIN＝天渡・緑、VANILLA_RED＝非対象
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: b.instanceId })
    assert(s5.players.p1.hand.includes(DARWIN) && !s5.players.p1.tegamoto.includes(DARWIN), "手元の天渡・緑のカードを手札に戻した")
    assert(s5.players.p1.tegamoto.includes(VANILLA_RED), "対象外は手元に残る")
}

console.log("=== 3. BS51-063（F51-24: 相手の効果で戻る魔影/妖戒をトラッシュへ + 妖戒ノ調回収） ===")
{
    // 3-a. 相手の効果で妖戒スピリットが手札に戻るとき → トラッシュへ & 妖戒ノ調回収 & 破壊時は出ない
    const s = game("063-opponent-bounce")
    const shami = put(s, "p1", SHAMI, 1)
    put(s, "p1", HITOTSUME, 1)
    s.players.p1.trashCards = [YOKAI_NO_SHIRABE]
    shami.isRested = true
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p1.hand.includes(YOKAI_NO_SHIRABE), "トラッシュの妖戒ノ調を手札に戻した")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.field.spirits.length === 1, "戻された妖戒は手札ではなくトラッシュへ")
    assert(shami.isRested === true, "破壊ではないので一つ目ボーズの『破壊時』回復は発揮しない")

    // 3-b. 妖戒ノ調がトラッシュに無くても、かわりにトラッシュに置かれる
    const s2 = game("063-no-shirabe")
    put(s2, "p1", SHAMI, 1)
    s2.players.p1.trashCards = []
    resolveAction(s2, "p2", null, { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"] } })
    assert(s2.players.p1.trashCards.includes(SHAMI) && s2.players.p1.field.spirits.length === 0, "妖戒ノ調が無くてもトラッシュに置かれる")

    // 3-c. 自分の効果で戻るときは変わらない（通常通り手札に戻る）
    const s3 = game("063-own-bounce")
    put(s3, "p1", SHAMI, 1)
    s3.players.p1.trashCards = [YOKAI_NO_SHIRABE]
    resolveAction(s3, "p1", null, { type: "return", to: "hand", side: "own", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.players.p1.hand.includes(SHAMI) && !s3.players.p1.hand.includes(YOKAI_NO_SHIRABE), "自分の効果なら通常通り手札に戻り妖戒ノ調は回収しない")

    // 3-d. 同時に2体戻るとき → 2体ともトラッシュへ & 妖戒ノ調は1枚だけ回収（重複しない）
    const s4 = game("063-two-at-once")
    put(s4, "p1", SHAMI, 1)
    put(s4, "p1", HITOTSUME, 1)
    s4.players.p1.trashCards = [YOKAI_NO_SHIRABE, YOKAI_NO_SHIRABE]
    resolveAction(s4, "p2", null, { type: "return", to: "hand", count: 2, filter: { kinds: ["spirit"] } })
    assert(s4.players.p1.field.spirits.length === 0, "2体とも場を離れた")
    assert(s4.players.p1.trashCards.includes(SHAMI) && s4.players.p1.trashCards.includes(HITOTSUME), "2体ともトラッシュに置かれた")
    assert(s4.players.p1.hand.filter((id) => id === YOKAI_NO_SHIRABE).length === 1, "同時2体でも妖戒ノ調の回収は1枚")
}

console.log("=== 4. BS51-030（e1: トラッシュ回収 + F51-13: トラッシュの「冥府」をバロック・ボルドーの下に裏向きで置く） ===")
{
    // 4-a. e1: 「冥府三巨頭」を含む自分のスピリット召喚でトラッシュから手札に戻せる
    const s = game("030-e1")
    s.players.p1.trashCards = [DESTUNEL]
    s.players.p1.hand = [BAROQUE]
    s.players.p1.reserve = 10
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `バロック・ボルドー召喚成功: ${err}`)
    assert(s.players.p1.hand.includes(DESTUNEL) && !s.players.p1.trashCards.includes(DESTUNEL), "冥府三巨頭召喚でトラッシュから手札に戻った")

    // 非対象スピリット召喚では戻らない
    const sNo = game("030-e1-nomatch")
    sNo.players.p1.trashCards = [DESTUNEL]
    sNo.players.p1.hand = [VANILLA_RED]
    handleAction(sNo, "p1", { type: "summon", handIndex: 0 })
    assert(sNo.players.p1.trashCards.includes(DESTUNEL) && !sNo.players.p1.hand.includes(DESTUNEL), "冥府三巨頭以外の召喚では戻らない")

    // 4-b. e2 成立：自身を疲労させてトラッシュの「冥府」1枚を裏向きでバロック・ボルドーの下に置く（煌臨元ではない Q8125・相手に見えない）
    const s2 = game("030-e2-ok")
    const d2 = put(s2, "p1", DESTUNEL, 1)
    const b2 = put(s2, "p1", BAROQUE, 1)
    s2.players.p1.trashCards = [VANILLA_RED, DESTUNEL] // DESTUNEL＝「冥府」を含む
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: d2.instanceId, effectId: "BS51-030-e2" })
    assert(err2 === null, `BS51-030-e2起動成功: ${err2}`)
    assert(d2.isRested === true, "コストとしてデストゥネルが疲労した")
    assert((b2.underCards ?? []).length === 1 && b2.underCards?.[0] === DESTUNEL, "冥府カードがバロック・ボルドーの下に裏向きで置かれた")
    assert((b2.kourinOrigins ?? []).length === 0, "煌臨元カードとしては数えない（Q8125）")
    assert(!s2.players.p1.trashCards.includes(DESTUNEL) && s2.players.p1.trashCards.includes(VANILLA_RED), "トラッシュから該当カードだけ減った")
    // 相手視点（viewFor）では中身が見えず枚数だけ見える
    const oppView = viewFor(s2, { kind: "player", pid: "p2" })
    const oppViewBaroque = oppView.players.p1.field.spirits.find((sp) => sp.instanceId === b2.instanceId)
    assert(oppViewBaroque !== undefined && oppViewBaroque.underCards === undefined && oppViewBaroque.underCount === 1, "置いたカードは相手に見えない（underCount=1 のみ）")

    // 4-c. トラッシュに「冥府」のカードが無いときは使えない
    const s3 = game("030-e2-no-meifu")
    const d3 = put(s3, "p1", DESTUNEL, 1)
    put(s3, "p1", BAROQUE, 1)
    s3.players.p1.trashCards = [VANILLA_RED]
    const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: d3.instanceId, effectId: "BS51-030-e2" })
    assert(err3 !== null, "トラッシュに冥府が無いときは使えない")
    assert(d3.isRested === false, "使えないときは疲労しない")

    // 4-d. 「冥府三巨頭バロック・ボルドー」が場にいないときは使えない
    const s4 = game("030-e2-no-baroque")
    const d4 = put(s4, "p1", DESTUNEL, 1)
    s4.players.p1.trashCards = [DESTUNEL]
    const err4 = handleAction(s4, "p1", { type: "activateAbility", instanceId: d4.instanceId, effectId: "BS51-030-e2" })
    assert(err4 !== null, "バロック・ボルドーがいないときは使えない")
    assert(d4.isRested === false, "使えないときは疲労しない")

    // 4-e. もう疲労しているときは使えない
    const s5 = game("030-e2-rested")
    const d5 = put(s5, "p1", DESTUNEL, 1)
    d5.isRested = true
    const b5 = put(s5, "p1", BAROQUE, 1)
    s5.players.p1.trashCards = [DESTUNEL]
    const err5 = handleAction(s5, "p1", { type: "activateAbility", instanceId: d5.instanceId, effectId: "BS51-030-e2" })
    assert(err5 !== null, "すでに疲労しているときは使えない")
    assert((b5.underCards ?? []).length === 0, "下に置かれない")

    // 4-f. バロック・ボルドーが2体・トラッシュに冥府2枚あるとき（interactiveTargets: true）→ どちらも選べる
    const s6 = game("030-e2-pick2", true)
    const d6 = put(s6, "p1", DESTUNEL, 1)
    const b6a = put(s6, "p1", BAROQUE, 1)
    const b6b = put(s6, "p1", BAROQUE, 1)
    s6.players.p1.trashCards = [DESTUNEL, BAROQUE]
    const err6 = handleAction(s6, "p1", { type: "activateAbility", instanceId: d6.instanceId, effectId: "BS51-030-e2" })
    assert(err6 === null, `対話起動エラーなし: ${err6}`)
    assert(s6.pendingChoice?.kind === "card" && s6.pendingChoice.cardZone === "trash", `トラッシュカード選択で止まる（実際:${s6.pendingChoice?.kind}）`)
    const err6Card = handleAction(s6, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(err6Card === null, `2枚目の冥府カード選択エラーなし: ${err6Card}`)
    assert(s6.pendingChoice?.kind === "target" && s6.pendingChoice.candidates.length === 2, `2体のバロック・ボルドーから選べる（実際:${s6.pendingChoice?.kind}）`)
    const err6Host = handleAction(s6, "p1", { type: "resolveChoice", instanceId: b6b.instanceId })
    assert(err6Host === null, `2体目のバロック・ボルドー選択エラーなし: ${err6Host}`)
    assert(s6.pendingChoice === null, "選択完了してpendingChoice解消")
    assert((b6a.underCards ?? []).length === 0 && b6b.underCards?.[0] === BAROQUE, "選んだ2体目のバロック・ボルドーの下に選んだカードが置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part2258）")
