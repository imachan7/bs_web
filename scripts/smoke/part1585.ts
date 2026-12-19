// smoke パート1585（#1592: 再描画でカード画像の <img> を作り直さない）
// コア移動のたびに盤面・手札の全 <img> が新規作成され、デコード待ちの空白フレームで
// 画面がちらついていた。preserveImages が旧要素を新 DOM へ移し替えることを確かめる。
// ブラウザが無いので、preserveImages が使う範囲だけの最小の疑似 DOM で見る
import { assert } from "./helpers"
import { preserveImages } from "../../public/src/cardArt"

class FakeImg {
    className: string
    alt = ""
    parent: FakeBox | null = null
    private attrs = new Map<string, string>()
    constructor(className: string, src: string) {
        this.className = className
        this.attrs.set("src", src)
    }
    getAttribute(name: string): string | null {
        return this.attrs.get(name) ?? null
    }
    setAttribute(name: string, value: string): void {
        this.attrs.set(name, value)
    }
    removeAttribute(name: string): void {
        this.attrs.delete(name)
    }
    replaceWith(next: FakeImg): void {
        if (!this.parent) return
        const i = this.parent.children.indexOf(this)
        this.parent.children[i] = next
        next.parent = this.parent
        this.parent = null
    }
}

class FakeBox {
    children: FakeImg[] = []
    append(img: FakeImg): void {
        img.parent = this
        this.children.push(img)
    }
    querySelectorAll(selector: string): FakeImg[] {
        return selector === "img" ? [...this.children] : []
    }
}

function box(...imgs: FakeImg[]): FakeBox {
    const b = new FakeBox()
    for (const img of imgs) b.append(img)
    return b
}

console.log("=== 1. 同じ src・class の画像は旧要素が移し替えられる ===")
{
    const oldA = new FakeImg("card-art", "/imgs/cards/md/BS01/BS01-001.webp")
    const oldB = new FakeImg("card-art", "/imgs/cards/md/BS01/BS01-003.webp")
    const prev = box(oldA, oldB)
    const next = box(
        new FakeImg("card-art", "/imgs/cards/md/BS01/BS01-001.webp"),
        new FakeImg("card-art", "/imgs/cards/md/BS01/BS01-003.webp"),
    )
    preserveImages(prev as never, next as never)
    assert(next.children[0] === oldA && next.children[1] === oldB, "両方とも旧要素そのもの")
}

console.log("=== 2. 同じ画像が複数あるときは順に使い回し、余りは新規のまま ===")
{
    const oldA = new FakeImg("card-art", "/a.webp")
    const prev = box(oldA)
    const next = box(new FakeImg("card-art", "/a.webp"), new FakeImg("card-art", "/a.webp"))
    const fresh = next.children[1]
    preserveImages(prev as never, next as never)
    assert(next.children[0] === oldA, "1枚目は旧要素")
    assert(next.children[1] === fresh, "2枚目は新規要素のまま")
}

console.log("=== 3. src や class が違う画像は移し替えない ===")
{
    const oldA = new FakeImg("card-art", "/a.webp")
    const prev = box(oldA)
    const next = box(new FakeImg("card-art", "/b.webp"), new FakeImg("brave-art", "/a.webp"))
    const [freshB, freshC] = next.children
    preserveImages(prev as never, next as never)
    assert(next.children[0] === freshB && next.children[1] === freshC, "どちらも新規要素のまま")
    assert(oldA.parent === prev, "旧要素は元の場所に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1585）")
