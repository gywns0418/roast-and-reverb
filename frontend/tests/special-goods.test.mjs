import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMonthlySource, goodsKind } from "../src/utils/monthlySource.js";
import { currentMonthlyCatalog } from "../src/utils/currentMonthlyCatalog.js";

const metadata = { title: "[스페셜 월픽 (11/12~11/25)] 오페퍼", edition: "special", month: "2026-11", saleStart: "2026-11-12", saleEnd: "2026-11-25", roastery: "오페퍼", sourceUrl: "https://unspecialty.com/product/detail.html?product_no=1005", detailSourceUrl: "https://unspecialty-community-bucket.s3.ap-northeast-2.amazonaws.com/x/x.json", stock: {} };
const data = { items: [
  { name: "레드 팝 (언스페셜티 블렌드) (15g)", nameEnglish: "Red Pop\nblend", type: "opepper-blend", openAt: 0, flavors: [] },
  { name: "페퍼 크러셔", nameEnglish: "Pepper Crusher", type: "opepper-tools", openAt: 0, flavors: [] },
] };

test("non-coffee special pick keeps goods apart from beans", () => {
  const product = normalizeMonthlySource(metadata, data, new Date("2026-11-16T00:00:00Z"));
  assert.equal(product.items.length, 0);
  assert.deepEqual(product.goods.map((g) => [g.name, g.nameEnglish, g.kind]), [
    ["레드 팝 (언스페셜티 블렌드) (15g)", "Red Pop blend", "블렌드"],
    ["페퍼 크러셔", "Pepper Crusher", "도구"],
  ]);
  assert.equal(product.stock, undefined);
  assert.deepEqual(currentMonthlyCatalog([product], "2026-11-16").length, 1);
  assert.deepEqual(currentMonthlyCatalog([product], "2026-11-26").length, 0);
});

test("non-special source without coffee is still rejected", () => {
  assert.throws(() => normalizeMonthlySource({ ...metadata, edition: "regular" }, data), /원두 항목이 없는/);
  assert.equal(goodsKind("something-else"), "기타 상품");
});

test("two specials on sale at the same time each get a series button", async () => {
  const { currentEditionTabs } = await import("../src/utils/currentMonthlyCatalog.js");
  const editions = [["regular", "월픽"], ["small", "스몰 월픽"], ["special", "스페셜 월픽"]];
  const rows = [
    { edition: "special", roastery: "A", sourceUrl: "s1", goods: [{}] },
    { edition: "regular", roastery: "R", sourceUrl: "r", items: [{}] },
    { edition: "special", roastery: "B", sourceUrl: "s2", goods: [{}] },
  ];
  const tabs = currentEditionTabs(rows, editions);
  assert.deepEqual(tabs.map((t) => [t.label, t.product.roastery, t.shared]), [["월픽", "R", false], ["스페셜 월픽", "A", true], ["스페셜 월픽", "B", true]]);
  assert.equal(new Set(tabs.map((t) => t.key)).size, 3);
});

test("goods filed under coffee types stay goods unless the source has coffee facts", () => {
  const items = [
    { name: "귤 말랭이 (3ea)", type: "single origin", openAt: 0, options: [], flavors: [] },
    { name: "레드 팝 (언스페셜티 블렌드) (15g)", type: "unspecialty blend", openAt: 0, options: [], flavors: [] },
    { name: "캄폿 라운드 블랙 페퍼 (15g)", type: "single origin", openAt: 0, options: [], flavors: [] },
    { name: "싱글오리진 13종 디스커버리 세트 (총 87g)", type: "single origin", openAt: 0, options: [], flavors: [] },
    { name: "톳뿌추 (1.5g x 15ea)", type: "special single", openAt: 0, options: [], flavors: [] },
  ];
  const now = new Date("2026-11-16T00:00:00Z");
  const product = normalizeMonthlySource(metadata, { items }, now);
  assert.equal(product.items.length, 0);
  assert.deepEqual(product.goods.map((g) => g.kind), ["기타 상품", "블렌드", "통후추·싱글 오리진", "통후추·싱글 오리진", "뿌추"]);
  const coffee = { name: "#1 에티오피아", type: "single origin", openAt: 0, details: { specs: [{ label: "컵 노트", value: "자스민" }] } };
  assert.equal(normalizeMonthlySource(metadata, { items: [coffee] }, now).items.length, 1);
  assert.equal(normalizeMonthlySource({ ...metadata, title: "[스페셜 커피 월픽 (11/12~11/25)] 로스터리" }, { items: [items[0]] }, now).items.length, 1);
});
