// smoke パート1298（BS29 u08：F15 combinedBraveColors・F16 handReductionVoid・blockTriggersAsAttackGrant.kinds・opponentCantAttackByCost.kinds・BS19-078 付与分の軽減シンボルも消える）
import { assert, createInstance, effectiveBp, effectiveCost, getCard } from "./helpers"
import { scenario } from "./scenario"
import { attachBrave } from "../../server/src/logic/brave"

const MONO = "BS29-003" // モノニクス（赤・コスト3・地竜）
const MOUNT = "BS29-069" // デッキマウンテン（白ネクサス・コスト4）
const HARVEY = "BS29-038" // 海賊砲手ハーヴィー（青・コスト4・闘神）
const RYUMAN = "BS29-041" // 龍剣聖リューマン・マスターエッジ（赤U・コスト3）
const SILIMA = "BS29-048" // アルティメット・シリマナイト（白U・コスト4・甲竜・Uトリガー）
const MALA = "BS29-027" // マラカイト・ドラゴン（白・コスト8・甲竜）
const EURO = "BS29-023" // 調査員エウロー（白・コスト3・軽減6色）
const BEARD = "BS29-005" // ベアードイーグル（赤・コスト4・軽減[赤,赤]。手札コスト計算用）
const BELL = "BS01-089" // デュアルキャノン・ベル（白・コスト4・効果なし。アタック用ホスト）
const LOCK = "BS03-080" // ロック・ゴレム（青・コスト3・軽減[青,青]）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1）
const REDBRAVE = "SD26-009" // 火槍アルタイル（赤ブレイヴ・コスト2・合体条件コスト3以上のアルティメット）
const GREENBRAVE = "BS10-067" // からくり犬シバ（緑ブレイヴ・コスト3）
const BLUEBRAVE = "BS29-064" // 双刃リゲルエッジ（青ブレイヴ・コスト4・合体条件コスト3以上のスピリット/アルティメット）
const GURO = "BS19-078" // 海獣グーロ（青ブレイヴ・コスト4・合体条件コスト4以上）
const ARKE = "BS03-066" // 天使アルケー（黄・コスト6・黄マジックに[黄][黄]を付与）
const PIYON = "BS02-049" // ピヨン（黄・コスト0）
const SECOND = "BS06-107" // セカンドサイト（黄マジック・コスト3・軽減[黄]）
const RANDOLPH = "BS03-096" // 巨人王ランドルフ（青・コスト6・闘神）
const GUN = "BS01-074" // バーサーカー・ガン（白・コスト1・バニラ）

assert(
    getCard(MONO).name === "モノニクス" &&
        getCard(MOUNT).name === "デッキマウンテン" &&
        getCard(HARVEY).name === "海賊砲手ハーヴィー" &&
        getCard(RYUMAN).name === "龍剣聖リューマン・マスターエッジ" &&
        getCard(SILIMA).name === "アルティメット・シリマナイト" &&
        getCard(MALA).name === "マラカイト・ドラゴン" &&
        getCard(EURO).name === "調査員エウロー" &&
        getCard(BEARD).name === "ベアードイーグル" &&
        getCard(LOCK).name === "ロック・ゴレム" &&
        getCard(GURO).name === "海獣グーロ" &&
        getCard(ARKE).name === "天使アルケー" &&
        getCard(SECOND).name === "セカンドサイト" &&
        getCard(RANDOLPH).name === "巨人王ランドルフ" &&
        getCard(GUN).name === "バーサーカー・ガン" &&
        getCard(REDBRAVE).name === "火槍アルタイル" &&
        getCard(BLUEBRAVE).name === "双刃リゲルエッジ" &&
        getCard(BELL).name === "デュアルキャノン・ベル" &&
        getCard(GREENBRAVE).name === "からくり犬シバ",
    "カードの確認",
)

const ignore = /.*/

// F15 003-2 動く：赤ブレイヴと合体したアルティメットのアタックは、ライフで受けられずアルティメットでブロックできる
console.log("=== F15 003-2 動く：赤ブレイヴ合体のアルティメットはライフで受けられない ===")
scenario({
    name: "u08-003-2-red",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: MONO, label: "モノニクス", cores: 3 }],
            ultimates: [{ card: RYUMAN, label: "自U", brave: { card: REDBRAVE, label: "赤ブレイヴ" } }],
        },
        opp: {
            spirits: [{ card: VAN, label: "相手スピ" }],
            ultimates: [{ card: RYUMAN, label: "相手U" }],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自U") })
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手U") })
        t.closeFlash()
        assert(t.state.players[t.opp].life === 5, "ブロックされたのでライフは減らない")
    },
    expect: [],
    ignore,
})

// F15 003-2 動く（some 判定）：赤＋青のブレイヴ2つと合体しても、赤が1つあれば付く
console.log("=== F15 003-2 動く：ブレイヴ2つのうち1つが赤なら付く ===")
scenario({
    name: "u08-003-2-two-braves",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: MONO, label: "モノニクス", cores: 3 }],
            ultimates: [{ card: RYUMAN, label: "自U", brave: { card: REDBRAVE, label: "赤ブレイヴ" } }],
        },
        opp: { spirits: [{ card: VAN, label: "相手スピ" }] },
    },
    steps(t) {
        const blue = createInstance(BLUEBRAVE, t.state.turn - 1, 0)
        attachBrave(t.state, t.me, t.inst("自U"), blue)
        t.act("me", { type: "attack", instanceId: t.id("自U") })
        t.closeFlash()
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手スピ") })
        t.closeFlash()
        assert(t.state.players[t.opp].life === 5, "ブロックされたのでライフは減らない")
    },
    expect: [],
    ignore,
})

// F15 003-2 動かない：青ブレイヴだけと合体したアルティメットはライフで受けられる
console.log("=== F15 003-2 動かない：青ブレイヴだけの合体はライフで受けられる ===")
scenario({
    name: "u08-003-2-blue",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: MONO, label: "モノニクス", cores: 3 }],
            ultimates: [{ card: RYUMAN, label: "自U", brave: { card: BLUEBRAVE, label: "青ブレイヴ" } }],
        },
        opp: { spirits: [{ card: VAN, label: "相手スピ" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自U") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受けられる")
    },
    expect: [],
    ignore,
})

// F15 003-2 動かない：合体していないアルティメットはライフで受けられる
console.log("=== F15 003-2 動かない：合体していないアルティメットはライフで受けられる ===")
scenario({
    name: "u08-003-2-uncombined",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: MONO, label: "モノニクス", cores: 3 }],
            ultimates: [{ card: RYUMAN, label: "自U" }],
        },
        opp: { spirits: [{ card: VAN, label: "相手スピ" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自U") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受けられる")
    },
    expect: [],
    ignore,
})

// 003-1 動く：自分のライフが減ったとき、トラッシュの赤ブレイヴを手札に戻す
console.log("=== 003-1 動く：自分のライフが減ったとき赤ブレイヴが手札に戻る ===")
scenario({
    name: "u08-003-1-own-life",
    start: {
        turn: "opp",
        phase: "attack",
        me: { spirits: [{ card: MONO, label: "モノニクス", cores: 1 }], trash: [REDBRAVE] },
        opp: { spirits: [{ card: VAN, label: "相手スピ" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("相手スピ") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        assert(t.state.players[t.me].life === 4, "ライフが1減る")
        assert(t.state.players[t.me].hand.includes(REDBRAVE), "赤ブレイヴが手札に戻る")
        assert(!t.state.players[t.me].trashCards.includes(REDBRAVE), "トラッシュから無くなる")
    },
    expect: [],
    ignore,
})

// 003-1 動く：相手のライフが減ったとき、トラッシュの緑ブレイヴを手札に戻す
console.log("=== 003-1 動く：相手のライフが減ったとき緑ブレイヴが手札に戻る ===")
scenario({
    name: "u08-003-1-opp-life",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: MONO, label: "モノニクス", cores: 1 }, { card: VAN, label: "自スピ" }], trash: [GREENBRAVE] },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自スピ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "相手のライフが1減る")
        assert(t.state.players[t.me].hand.includes(GREENBRAVE), "緑ブレイヴが手札に戻る")
        assert(!t.state.players[t.me].trashCards.includes(GREENBRAVE), "トラッシュから無くなる")
    },
    expect: [],
    ignore,
})

// 003-1 動かない：トラッシュのブレイヴが青だけなら戻らない（赤/緑だけが対象）
console.log("=== 003-1 動かない：青ブレイヴだけでは戻らない ===")
scenario({
    name: "u08-003-1-blue-only",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: MONO, label: "モノニクス", cores: 1 }, { card: VAN, label: "自スピ" }], trash: [BLUEBRAVE] },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("自スピ") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "相手のライフが1減る")
        assert(!t.state.players[t.me].hand.includes(BLUEBRAVE), "青ブレイヴは手札に戻らない")
        assert(t.state.players[t.me].trashCards.includes(BLUEBRAVE), "青ブレイヴはトラッシュに残る")
    },
    expect: [],
    ignore,
})

// F16① 069-1 動く：コスト3のスピリットの赤/緑/黄/紫の軽減シンボルが無くなる（白は残る）
console.log("=== F16① 069-1 動く：コスト3の6色軽減は白だけ残る ===")
scenario({
    name: "u08-069-1-with",
    start: {
        turn: "me",
        phase: "main",
        me: {
            spirits: [{ card: VAN, label: "自スピ" }, { card: GUN, label: "白スピ" }],
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            hand: [EURO],
        },
        opp: {},
    },
    steps(t) {
        // 赤シンボル1（自スピ）＋白シンボル2（白スピ＋デッキマウンテン）。軽減が無ければコスト1、赤が消えて白だけ残ればコスト2
        assert(effectiveCost(t.state, t.me, getCard(EURO)) === 2, "赤の軽減が消えて白だけ残るのでコスト2")
    },
    expect: [],
    ignore,
})

// F16① 069-1 対照：デッキマウンテンが無ければ赤も使えてコスト1
console.log("=== F16① 069-1 対照：無ければ赤も使えてコスト1 ===")
scenario({
    name: "u08-069-1-without",
    start: {
        turn: "me",
        phase: "main",
        me: {
            spirits: [{ card: VAN, label: "自スピ" }, { card: GUN, label: "白スピ" }],
            hand: [EURO],
        },
        opp: {},
    },
    steps(t) {
        // デッキマウンテンが無ければ赤シンボル1＋白シンボル1でコスト1
        assert(effectiveCost(t.state, t.me, getCard(EURO)) === 1, "デッキマウンテンが無ければ赤も白も使えてコスト1")
    },
    expect: [],
    ignore,
})

// F16① 069-1 動かない：青の軽減シンボルは残る（青2つでコスト1）
console.log("=== F16① 069-1 動かない：青の軽減シンボルは残る ===")
scenario({
    name: "u08-069-1-blue-stays",
    start: {
        turn: "me",
        phase: "main",
        me: {
            spirits: [{ card: HARVEY, label: "ハーヴィー" }],
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            hand: [LOCK],
        },
        opp: {},
    },
    steps(t) {
        // 青シンボル1（ハーヴィー）。青の軽減2つのうち1つが使えてコスト2。青まで消えていたらコスト3
        assert(effectiveCost(t.state, t.me, getCard(LOCK)) === 2, "青の軽減は残るのでコスト2")
    },
    expect: [],
    ignore,
})

// F16① 069-1 動かない：コスト4のスピリットは対象外（赤の軽減が残る）
console.log("=== F16① 069-1 動かない：コスト4は対象外 ===")
scenario({
    name: "u08-069-1-cost4",
    start: {
        turn: "me",
        phase: "main",
        me: {
            spirits: [{ card: VAN, label: "自スピ" }, { card: MONO, label: "モノニクス", cores: 1 }],
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            hand: [BEARD],
        },
        opp: {},
    },
    steps(t) {
        // 赤シンボル2。コスト4は対象外なので赤2つが使えてコスト2
        assert(effectiveCost(t.state, t.me, getCard(BEARD)) === 2, "コスト4は対象外なので赤の軽減が残る")
    },
    expect: [],
    ignore,
})

// F16① 069-1 動かない：アタックステップでは効かない（『お互いのメインステップ』限定）
console.log("=== F16① 069-1 動かない：アタックステップでは効かない ===")
scenario({
    name: "u08-069-1-attack-step",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: VAN, label: "自スピ" }],
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            hand: [EURO],
        },
        opp: {},
    },
    steps(t) {
        assert(effectiveCost(t.state, t.me, getCard(EURO)) === 1, "アタックステップでは赤も使えてコスト1")
    },
    expect: [],
    ignore,
})

// F16① 069-1 動かない：手札以外から出すときは軽減シンボルは消えない（「お互いの手札にある〜」限定）
console.log("=== F16① 069-1 動かない：手札以外から出すときは赤も使える ===")
scenario({
    name: "u08-069-1-not-from-hand",
    start: {
        turn: "me",
        phase: "main",
        me: {
            spirits: [{ card: VAN, label: "自スピ" }, { card: GUN, label: "白スピ" }],
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            hand: [EURO],
        },
        opp: {},
    },
    steps(t) {
        // トラッシュの【不死】やデッキ・バーストから出すときは fromHand=false で計算される。
        // 手札のカードだけが対象なので、赤の軽減が残って赤1＋白1でコスト1（手札からなら赤が消えてコスト2）
        assert(effectiveCost(t.state, t.me, getCard(EURO), false, [], false, false) === 1, "手札以外から出すときは赤も使えてコスト1")
    },
    expect: [],
    ignore,
})

// BS19-078 動く：合体アタック中、相手の黄マジックの軽減は印刷分も付与分も消える
console.log("=== BS19-078 動く：合体アタック中は付与された軽減シンボルも消える ===")
scenario({
    name: "u08-bs19-078-granted",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: BELL, label: "デュアルキャノン・ベル", cores: 1, brave: { card: GURO, label: "グーロ" } }],
        },
        opp: {
            spirits: [{ card: ARKE, label: "アルケー", cores: 1 }, { card: PIYON, label: "ピヨン1" }, { card: PIYON, label: "ピヨン2" }],
            hand: [SECOND],
        },
    },
    steps(t) {
        // 黄シンボル3（アルケー＋ピヨン2）。印刷[黄]1＋付与[黄][黄]2でコスト0
        assert(effectiveCost(t.state, t.opp, getCard(SECOND)) === 0, "アタック前は印刷＋付与でコスト0")
        t.act("me", { type: "attack", instanceId: t.id("デュアルキャノン・ベル") })
        t.closeFlash()
        // バトル中は印刷分も付与分も消えてコスト3。印刷だけ消える旧挙動なら付与2つが残ってコスト1
        assert(effectiveCost(t.state, t.opp, getCard(SECOND)) === 3, "バトル中は印刷＋付与とも消えてコスト3")
        t.act("opp", { type: "takeLife" })
        // 合体スピリットはシンボル2つ（白＋青）ぶんライフを減らす
        assert(t.state.players[t.opp].life === 3, "ライフで受ける（シンボル2つぶん）")
    },
    expect: [],
    ignore,
})

// BS19-078 動かない：グーロと合体していなければ、合体アタック中も軽減は残る
console.log("=== BS19-078 動かない：合体していなければ軽減は残る ===")
scenario({
    name: "u08-bs19-078-uncombined",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            spirits: [{ card: BELL, label: "デュアルキャノン・ベル", cores: 1 }],
        },
        opp: {
            spirits: [{ card: ARKE, label: "アルケー", cores: 1 }, { card: PIYON, label: "ピヨン1" }, { card: PIYON, label: "ピヨン2" }],
            hand: [SECOND],
        },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("デュアルキャノン・ベル") })
        t.closeFlash()
        assert(effectiveCost(t.state, t.opp, getCard(SECOND)) === 0, "合体していなければコスト0のまま")
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受ける")
    },
    expect: [],
    ignore,
})

// F16② 069-2 動く：アルティメットの『ブロック時』Uトリガーがアタック時に発揮する
console.log("=== F16② 069-2 動く：シリマナイトのUトリガーがアタック時に発揮する ===")
scenario({
    name: "u08-069-2-ultimate",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            ultimates: [{ card: SILIMA, label: "シリマナイト", cores: 1 }],
        },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("シリマナイト") })
        // デッキトップはロクケラトプス（コスト1・スピリット）でヒットし、さらにクリティカルヒットも付く。
        // BP+5000（ヒット）＋BP+5000（クリティカル）で 6000→16000。置いたカードは相手のトラッシュへ
        assert(effectiveBp(t.state, t.me, t.inst("シリマナイト")) === 16000, "Uトリガーがヒット＋クリティカルヒットでBP+10000")
        assert(t.state.players[t.opp].trashCards.includes(VAN), "置いたカードが相手のトラッシュへ")
        assert(t.state.players[t.opp].deck.length === 39, "相手のデッキが1枚減る")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受ける")
    },
    expect: [],
    ignore,
})

// F16② 069-2 動かない：デッキマウンテンがLv1なら、アルティメットの『ブロック時』はアタック時に発揮しない
console.log("=== F16② 069-2 動かない：Lv1ならUトリガーはアタック時に発揮しない ===")
scenario({
    name: "u08-069-2-lv1",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 0 }],
            ultimates: [{ card: SILIMA, label: "シリマナイト", cores: 1 }],
        },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("シリマナイト") })
        assert(effectiveBp(t.state, t.me, t.inst("シリマナイト")) === 6000, "Uトリガーは発揮せずBP6000のまま")
        assert(t.state.players[t.me].deck.length === 40, "デッキトップは置かれない")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受ける")
    },
    expect: [],
    ignore,
})

// F16② 069-2 動く：スピリットの『ブロック時』（バトル勝利時）もアタック時に発揮する
console.log("=== F16② 069-2 動く：マラカイトの『ブロック時』がアタック勝利時に発揮する ===")
scenario({
    name: "u08-069-2-spirit",
    start: {
        turn: "me",
        phase: "attack",
        me: {
            nexuses: [{ card: MOUNT, label: "デッキマウンテン", cores: 1 }],
            spirits: [{ card: MALA, label: "マラカイト", cores: 1 }],
        },
        opp: { spirits: [{ card: VAN, label: "相手スピ" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("マラカイト") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("相手スピ") })
        t.closeFlash()
        // BP7000 vs BP1000で勝利し、ライフクラッシュ1で相手のライフが4になる
        assert(t.state.players[t.opp].life === 4, "バトル勝利時のライフクラッシュでライフが減る")
        assert(t.state.players[t.opp].trashCards.includes(VAN), "ブロックしたスピリットは破壊される")
    },
    expect: [],
    ignore,
})

// F16③ 038-1 動く：相手のアタックステップでは、コスト3以下のスピリット/アルティメットはアタックできない
console.log("=== F16③ 038-1 動く：コスト3以下のスピリット/アルティメットはアタックできない ===")
scenario({
    name: "u08-038-1-blocked",
    start: {
        turn: "opp",
        phase: "attack",
        me: { spirits: [{ card: HARVEY, label: "ハーヴィー", cores: 1 }] },
        opp: {
            spirits: [{ card: MONO, label: "モノニクス" }, { card: BELL, label: "デュアルキャノン・ベル", cores: 1 }],
            ultimates: [{ card: RYUMAN, label: "リューマン", cores: 1 }],
        },
    },
    steps(t) {
        t.actRejected("opp", { type: "attack", instanceId: t.id("モノニクス") })
        t.actRejected("opp", { type: "attack", instanceId: t.id("リューマン") })
        t.act("opp", { type: "attack", instanceId: t.id("デュアルキャノン・ベル") })
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        assert(t.state.players[t.me].life === 4, "コスト4はアタックできてライフで受ける")
    },
    expect: [],
    ignore,
})

// F16③ 038-1 動かない：自分のアタックステップでは、コスト3のスピリットはアタックできる
console.log("=== F16③ 038-1 動かない：自分のアタックステップでは止めない ===")
scenario({
    name: "u08-038-1-own-turn",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: HARVEY, label: "ハーヴィー", cores: 1 }, { card: MONO, label: "モノニクス" }] },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("モノニクス") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受ける")
    },
    expect: [],
    ignore,
})

// 038-2 動く：【招雷】でバトル終了時にハーヴィーを破壊して、コスト6の闘神スピリットを無償召喚する
console.log("=== 038-2 動く：【招雷】でランドルフを無償召喚する ===")
scenario({
    name: "u08-038-2-shorai",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: HARVEY, label: "ハーヴィー", cores: 2 }], hand: [RANDOLPH] },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ハーヴィー") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受ける")
        assert(t.state.players[t.me].field.spirits.some((sp) => sp.cardId === RANDOLPH), "ランドルフが召喚される")
        assert(t.state.players[t.me].trashCards.includes(HARVEY), "ハーヴィーは破壊される")
    },
    expect: [],
    ignore,
})

// 038-2 動かない：手札に該当するスピリットが無ければ、【招雷】は発動せずハーヴィーは残る
console.log("=== 038-2 動かない：候補が無ければ【招雷】は発動しない ===")
scenario({
    name: "u08-038-2-no-candidate",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: HARVEY, label: "ハーヴィー", cores: 2 }], hand: [] },
        opp: {},
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("ハーヴィー") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        assert(t.state.players[t.opp].life === 4, "ライフで受ける")
        assert(t.state.players[t.me].field.spirits.some((sp) => sp.cardId === HARVEY), "ハーヴィーは場に残る")
        assert(!t.state.players[t.me].trashCards.includes(HARVEY), "ハーヴィーは破壊されない")
    },
    expect: [],
    ignore,
})

console.log("すべてのチェックに合格しました 🎉（part1298）")
