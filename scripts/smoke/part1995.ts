// 英語表示の土台（docs/design/LOCALIZATION.md）
import * as fs from "node:fs"
import * as path from "node:path"
import { cardName, cardText, lang, registerCardNames, setLang, tr, trMessage } from "../../shared/i18n"
import { compare, keysIn } from "../i18n-check"
import { loadAllCards } from "../../data/loadCards"
import { assert } from "./helpers"

const check = (label: string, ok: boolean): void => assert(ok, label)
const card = { cardId: "BS01-001", name: "ゴラドン", effect: "" }
check("日本語では原文がそのまま出る", tr`あと${3}枚` === "あと3枚" && cardName(card) === "ゴラドン" && lang() === "ja")

setLang("en", { ui: { "{0}を{1}枚": "{1} x {0}" }, cards: { "BS01-001": { name: "Goradon", effect: "" } }, messages: {} })
check("英語では語順を入れ替えて埋める", tr`${"A"}を${2}枚` === "2 x A")
check("訳の無い文は日本語で出る", tr`あと${3}枚` === "あと3枚")
check("英文の無いカードは、名前だけ英語で効果文は日本語", cardName(card) === "Goradon" && cardText({ ...card, effect: "疲労する" }) === "疲労する")
setLang("en", {
    ui: { 赤: "Red" },
    cards: { "BS01-001": { name: "Goradon", effect: "" }, "BS01-002": { name: "Rokceratops", effect: "" } },
    messages: { "{0}は{1}を召喚した。": "{0} summoned {1}.", "{0}：{1}": "{0}: {1}", "コア{0}個を置きますか？": "Place {0} core(s)?", "{0}の{1}": "{1} of {0}", "{0}：{1}体まで選んでください": "{0}: Choose up to {1}" },
})
registerCardNames([card, { cardId: "BS01-002", name: "ロクケラトプス" }])
check("サーバーの文は、型に合わせて訳し、中のカード名も英語にする", trMessage("ユウキはゴラドンを召喚した。") === "ユウキ summoned Goradon.")
check("いくつもの型に合うときは、細かい型を取り、残りも訳す", trMessage("ゴラドン：コア3個を置きますか？") === "Goradon: Place 3 core(s)?")
check("並べた名前は1つずつ訳す", trMessage("ゴラドン・ロクケラトプス") === "Goradon, Rokceratops")
check("「カード名：」を外した案内文も訳す", trMessage("2体まで選んでください") === "Choose up to 2" && trMessage("ゴラドン：2体まで選んでください") === "Goradon: Choose up to 2")
check("型に無い文は日本語のまま", trMessage("見たことのない文だ") === "見たことのない文だ")
setLang("en", null)
check("英語のデータが取れなければ日本語のまま", lang() === "ja" && cardName(card) === "ゴラドン")

check("入れ子の tr も1つずつ鍵になる", keysIn("tr`外${a ? tr`内${b}` : \"}\"}終`").join("|") === "外{0}終|内{0}")
check("{0} の抜けた訳を見つける", compare(["あと{0}枚"], { "あと{0}枚": "more" }).holes.length === 1 && compare([], { 古い: "old" }).unused.length === 1)

const en = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../data/i18n/en/cards.json"), "utf-8")) as Record<string, { name: string; effect: string }>
const stray = Object.entries(en).filter(([, v]) => v.name === "" || /\{\{|\}\}|\[\[|<\/?[a-z]/.test(v.effect))
check(`英語のカード名は空でなく、効果文に Wiki の書式が残っていない（${stray.slice(0, 5).map(([id]) => id).join()}）`, stray.length === 0)
const ids = new Set(loadAllCards().map((c) => c.cardId))
check("英語のデータに、サイトに無いカードが混ざっていない", Object.keys(en).every((id) => ids.has(id)))

console.log("すべてのチェックに合格しました 🎉（part1995）")
