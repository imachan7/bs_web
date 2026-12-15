// smoke パート1455（BS34 u03：F4 symbolAddGrant の self+filter / F5 simultaneous の if→destroy{all} / F16 moveSoulCore の from 複数指定 / F37 ソウルドラゴンのソウルコア支払い免除）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { timedPlayerRules } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const MUSHAREX = "BS34-007" // ムシャレックス（赤・スピリット・コスト5）
const ONIMARU = "BS34-058" // 炎龍刀オニマル・真打（赤・ブレイヴ・コスト6）
const LONGFIELD = "BS34-060" // No.20 ロングフィールド（赤・ネクサス・コスト3）
const SOUL_DRAGON = "BS31-X01" // 戦国龍ソウルドラゴン（赤・スピリット・コスト7・武竜・連刃）
const KIDO_RED = "BS32-004" // 虎の子タイガ（赤・スピリット・コスト4・Lv2起導赤）
const SUPER_ARMOR = "BS31-XX02" // 六絶神 鉄壁のクロム・リゼルファー（白・スピリット・Lv2 BP10000・超装甲全色）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MUSHAREX).name === "ムシャレックス" && getCard(MUSHAREX).type === "spirit", "BS34-007 はムシャレックス")
    assert(getCard(ONIMARU).name === "炎龍刀オニマル・真打" && getCard(ONIMARU).type === "brave", "BS34-058 は炎龍刀オニマル・真打")
    assert(getCard(LONGFIELD).name === "No.20 ロングフィールド" && getCard(LONGFIELD).type === "nexus", "BS34-060 はNo.20 ロングフィールド")
    assert(getCard(SOUL_DRAGON).name === "戦国龍ソウルドラゴン" && getCard(SOUL_DRAGON).family.includes("武竜"), "BS31-X01 は戦国龍ソウルドラゴン（武竜）")
    assert(getCard(KIDO_RED).name === "虎の子タイガ", "BS32-004 は虎の子タイガ")
    assert(getCard(SUPER_ARMOR).name === "六絶神 鉄壁のクロム・リゼルファー", "BS31-XX02 はクロム・リゼルファー")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058 はアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 はロクケラトプス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1a. F4（動く）：Lv3＋ソウルコア載せのムシャレックスがアタック中（および覚醒で途中移動）に緑シンボル+1 ===")
{
    const s = game("f4-works")
    const musha = putSpirit(s, "p1", MUSHAREX, 4)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: musha.instanceId })
    refreshLevelAsOverrides(s)
    assert((musha.symbolsAddedContinuous ?? []).length === 0, "非アタック中は Lv3＋ソウルコアでも緑シンボルは付かない")
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: musha.instanceId })
    refreshLevelAsOverrides(s)
    assert(musha.symbolsAddedContinuous?.includes("green") === true, "Lv3＋ソウルコア載せでアタック中は緑シンボルが1つ追加される")
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === lifeBefore - 2, "赤1＋追加緑1で相手のライフが2減る")
}
{
    // フラッシュ【覚醒】でアタック途中にソウルコアを移しても効き始める
    const s = game("f4-awaken-mid-attack")
    const musha = putSpirit(s, "p1", MUSHAREX, 5)
    const helper = putSpirit(s, "p1", VANILLA, 0)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: helper.instanceId }) // helper はソウルコア1個のみ
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: musha.instanceId })
    refreshLevelAsOverrides(s)
    assert((musha.symbolsAddedContinuous ?? []).length === 0, "ソウルコア無しでアタック開始時点は緑シンボルなし")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "awaken", instanceId: musha.instanceId, fromInstanceId: helper.instanceId, count: 1 })
    refreshLevelAsOverrides(s)
    assert(musha.symbolsAddedContinuous?.includes("green") === true, "アタック中の覚醒でソウルコアを置くと緑シンボルが追加される")
    const lifeBefore = s.players.p2.life
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === lifeBefore - 2, "途中から追加された緑シンボルもライフ減少に効く")
}

console.log("=== 1b. F4（動かない）：非アタック中・Lv2以下・ソウルコア無しでは付かない ===")
{
    const s = game("f4-not-working")
    const mushaLv2 = putSpirit(s, "p1", MUSHAREX, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: mushaLv2.instanceId })
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mushaLv2.instanceId })
    refreshLevelAsOverrides(s)
    assert((mushaLv2.symbolsAddedContinuous ?? []).length === 0, "Lv2（コア3）ではソウルコアがあってもアタック中に緑シンボルは付かない")
}

console.log("=== 2a. F5（動く）：起導発動で BP6000以下と超装甲持ちすべてを同時破壊し、派生解決後に無償召喚 ===")
{
    const s = game("f5-kido")
    const kido = putSpirit(s, "p1", KIDO_RED, 2)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: kido.instanceId })
    placeBurst(s, "p1", ONIMARU)
    const oppSmall = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppArmor1 = putSpirit(s, "p2", SUPER_ARMOR, 3) // Lv2 BP10000・超装甲全色
    const oppArmor2 = putSpirit(s, "p2", SUPER_ARMOR, 3) // 2体目（all破壊でないと残る）
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 1) // Lv3 BP6000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kido.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "BP6000以下の相手スピリットが破壊される")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor1.instanceId), "起導発動なので超装甲持ち1体目（BP10000）が破壊される")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor2.instanceId), "起導発動なので超装甲持ち2体目（BP10000）もすべて破壊される")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "相手のアルティメットは破壊されない")
    const onimaruOnField =
        s.players.p1.field.spirits.some((sp) => sp.cardId === ONIMARU) ||
        s.players.p1.field.combinedBraves.some((b) => b.cardId === ONIMARU)
    assert(onimaruOnField, "効果発揮後に炎龍刀オニマル・真打が無償で召喚される")
}

console.log("=== 2b. F5（動かない）：通常条件のライフ減少後発動では超装甲持ち（BP6000超）は破壊されない ===")
{
    const s = game("f5-normal-burst")
    s.turnPlayer = "p2"
    placeBurst(s, "p1", ONIMARU)
    const oppSmall = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppArmor = putSpirit(s, "p2", SUPER_ARMOR, 3) // Lv2 BP10000・超装甲全色
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 1) // Lv3 BP6000
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppArmor.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "通常発動でもBP6000以下の相手スピリットは破壊される")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor.instanceId), "通常発動では超装甲持ち（BP10000）は破壊されない")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "相手のアルティメットは破壊されない")
}

console.log("=== 2c. BS34-058-2（合体時）：バトル終了時にBP12000以下の相手スピリット1体を破壊 ===")
{
    const s = game("058-2-battle-end")
    const host = putSpirit(s, "p1", SOUL_DRAGON, 1) // コスト7
    const brave = putSpirit(s, "p1", ONIMARU, 1)
    s.phase = "main"
    handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
    const oppTarget = putSpirit(s, "p2", SOUL_DRAGON, 3) // Lv2 BP10000 <= 12000（耐性なし）
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "合体スピリットのアタックのバトル終了時にBP12000以下の相手スピリットを破壊する")
}

console.log("=== 3a. F16（動く）：リザーブまたは自分のスピリットのソウルコアをトラッシュに置いてBS34-060-2を発揮 ===")
{
    // リザーブから
    const s = game("f16-from-reserve")
    putNexus(s, "p1", LONGFIELD, 2) // Lv2
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" }) // attack 開始
    assert(s.players.p1.soulCore?.zone === "trash", "リザーブのソウルコアをトラッシュに置ける")
    assert(timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "期間つきルールが積まれる")
}
{
    // 自分のスピリットから
    const s = game("f16-from-spirit")
    putNexus(s, "p1", LONGFIELD, 2) // Lv2
    const sp = putSpirit(s, "p1", VANILLA, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: sp.instanceId })
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.soulCore?.zone === "trash", "自分のスピリットのソウルコアをトラッシュに置ける")
    assert(timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "期間つきルールが積まれる")
}

console.log("=== 3b. F16（動かない）：自分のネクサスやアルティメットの上のソウルコアは移せない ===")
{
    // ネクサス上
    const s = game("f16-from-nexus-blocked")
    const nx = putNexus(s, "p1", LONGFIELD, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: nx.instanceId }) // コア2でLv2だがソウルコアはネクサス上
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.soulCore?.zone === "instance", "ネクサス上のソウルコアはコストにできない")
    assert(!timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "期間つきルールは積まれない")
}
{
    // アルティメット上
    const s = game("f16-from-ultimate-blocked")
    putNexus(s, "p1", LONGFIELD, 2)
    const ult = putUltimate(s, "p1", ULTIMATE, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: ult.instanceId })
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.soulCore?.zone === "instance", "アルティメット上のソウルコアはコストにできない")
    assert(!timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "期間つきルールは積まれない")
}

console.log("=== 4a. F37（動く）：BS34-060-2 発揮後、後から出たソウルコア無しのソウルドラゴンも連刃を発揮（ありでも動かさない） ===")
{
    const s = game("f37-works-no-soul")
    putNexus(s, "p1", LONGFIELD, 2)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" }) // BS34-060-2 発揮（ソウルコアはトラッシュへ）
    assert(s.players.p1.soulCore?.zone === "trash", "前提：ソウルコアはトラッシュ")
    // 後から場に出たソウルドラゴン（ソウルコア無し）
    const dragon = putSpirit(s, "p1", SOUL_DRAGON, 1)
    handleAction(s, "p1", { type: "attack", instanceId: dragon.instanceId })
    assert(s.battle?.renjin !== undefined, "ソウルコアが置かれていなくても【連刃】を発揮できる")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアの位置は変わらない")
}
{
    // ソウルドラゴン自身にソウルコアが置かれていても実際に動かさずに発揮する
    const s = game("f37-works-keep-soul")
    putNexus(s, "p1", LONGFIELD, 2)
    const dragon = putSpirit(s, "p1", SOUL_DRAGON, 2)
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" }) // リザーブのソウルコアをトラッシュへ
    // テスト用に別効果でソウルコアがソウルドラゴンに戻った状況を再現
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: dragon.instanceId })
    const coresBefore = dragon.cores
    handleAction(s, "p1", { type: "attack", instanceId: dragon.instanceId })
    assert(s.battle?.renjin !== undefined, "ソウルコアが載っていても【連刃】を発揮できる")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === dragon.instanceId, "ソウルコアはトラッシュに動かされない")
    assert(dragon.cores === coresBefore, "ソウルドラゴンのコア数も減らない")
}

console.log("=== 4b. F37（動かない）：Lv1・ソウルドラゴン以外・次ターンには効かない ===")
{
    // Lv1では発揮できない
    const s = game("f37-lv1")
    putNexus(s, "p1", LONGFIELD, 0) // Lv1
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p1.soulCore?.zone === "reserve", "Lv1ではアタックステップ開始時効果は発揮しない")
    assert(!timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "Lv1ではルールが積まれない")
}
{
    // ソウルドラゴン以外のスピリットの moveSoulCore(to:"trash")（起導）には効かない
    const s = game("f37-non-soul-dragon")
    putNexus(s, "p1", LONGFIELD, 2)
    const kido = putSpirit(s, "p1", KIDO_RED, 3) // Lv2、ソウルコア無し
    placeBurst(s, "p1", ONIMARU)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" }) // ソウルコアはトラッシュへ
    handleAction(s, "p1", { type: "attack", instanceId: kido.instanceId })
    assert(s.players.p1.burst === ONIMARU, "カード名に「ソウルドラゴン」を含まないスピリットの起導は発動しない")
}
{
    // 次ターンには効かない
    const s = game("f37-next-turn")
    putNexus(s, "p1", LONGFIELD, 2)
    s.phase = "main"
    handleAction(s, "p1", { type: "nextPhase" })
    assert(timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "発動ターン中は有効")
    endTurn(s)
    assert(!timedPlayerRules(s, "p1").some((r) => r.type === "treatSoulCorePaidToTrashForPid"), "ターン終了後は切れる")
}

console.log("=== 4c. BS34-060-1（武竜がブロックされたとき1ドロー） ===")
{
    const s = game("060-1-blocked-draw")
    putNexus(s, "p1", LONGFIELD, 0)
    const dragon = putSpirit(s, "p1", SOUL_DRAGON, 1) // 系統：武竜
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: dragon.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "武竜スピリットがブロックされたとき1枚ドローする")
}

console.log("すべてのチェックに合格しました 🎉（part1455）")
