import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  sourceUrl,
  monthlyEdition,
  discoverMonthlyUrls,
  dataUrl,
  parseSourceHtml,
  normalizeMonthlySource,
} from "../src/utils/monthlySource.js";

test("only public vendor URLs are accepted, without credentials or alternate ports", () => {
  for (const url of [
    "http://127.0.0.1/product/detail.html?product_no=901",
    "https://unspecialty.com.evil.test/product/detail.html?product_no=901",
    "https://user@unspecialty.com/product/detail.html?product_no=901",
    "https://unspecialty.com:444/product/detail.html?product_no=901",
    "https://unspecialty.com/admin",
  ])
    assert.throws(() => sourceUrl(url));
  assert.throws(() => dataUrl("https://example.com/beans.json"));
});
test("source availability stays unknown without observed stock, and future openings stay upcoming", () => {
  const metadata = {
    sourceUrl: "https://unspecialty.com/product/detail.html?product_no=901",
    month: "2026-10",
    stock: {
      x: {
        option_value_orginal: ["#2 Ethiopia"],
        is_display: "T",
        is_selling: "F",
      },
    },
  };
  const data = {
    order: [
      { type: "date-divider", src: "10/19 오픈" },
      { type: "coffee", openAt: 3 },
      { type: "coffee", openAt: 0 },
    ],
    items: [
      {
        name: "#1 Brazil",
        type: "single origin",
        openAt: 0,
        details: { specs: [] },
      },
      {
        name: "#2 Ethiopia",
        type: "single origin",
        openAt: 0,
        details: { specs: [] },
      },
      {
        name: "#3 Panama",
        type: "special single",
        openAt: 3,
        details: { specs: [] },
      },
    ],
  };
  const result = normalizeMonthlySource(
    metadata,
    data,
    new Date("2026-10-13T00:00:00Z"),
  );
  assert.equal(result.items[0].availability, "unknown");
  assert.equal(result.items[0].openDate, "2026-10-01");
  assert.equal(result.items[1].availability, "sold-out");
  assert.equal(result.items[2].availability, "upcoming");
  assert.deepEqual(result.items[0].gauges, []);
});
test("verified October catalog retains cup notes, factual prices, future openings and excludes goods", () => {
  const catalog = JSON.parse(
    readFileSync(new URL("../public/data/monthly-picks.json", import.meta.url)),
  );
  const product = catalog.products.find((item) =>
    item.sourceUrl.endsWith("=901"),
  );
  assert.ok(product.items.length >= 50);
  const coldRoom = product.items.find((item) => item.name.startsWith("#49 "));
  assert.deepEqual(coldRoom.flavors, ["핑크 구아바", "장미", "목련", "키위"]);
  assert.equal(coldRoom.process, "Washed (Cold Room Dry)");
  assert.equal(coldRoom.prices[0].label, "30g");
  assert.ok(coldRoom.prices[0].price > 0);
  assert.equal(
    product.items.some((item) => item.category === "goods"),
    false,
  );
  assert.equal(
    product.items.find((item) => item.name.startsWith("#52 ")).openDate,
    "2026-10-19",
  );
  assert.equal(
    product.items.find((item) => item.name.startsWith("#12 ")).openDate,
    "2026-10-05",
  );
  assert.notEqual(
    product.items.find((item) => item.name.startsWith("#49 ")).availability,
    "upcoming",
  );
});
test("missing source structure fails rather than fabricating a new month or empty catalog", () => {
  assert.throws(() =>
    parseSourceHtml(
      "<html>captcha</html>",
      "https://unspecialty.com/product/detail.html?product_no=901",
    ),
  );
  assert.throws(() => normalizeMonthlySource({}, { items: [] }));
});

test('discover all coffee editions, exclude old months and machines, respect actual sale dates',()=>{
 const now=new Date('2026-10-18T01:00:00Z');
 const titles=['[10월 커피 월픽] UFO (10/1~10/31)','[글로벌 월픽] Loquat Coffee (10/12~10/18)','[10월 커피 스몰월픽] 언더빈 (10/18~10/31)','[10월 머신 월픽] 도구','[9월 커피 월픽] 이전 (9/1~9/30)'];
 const html=titles.map((t,i)=>`<a href="/product/detail.html?product_no=${900+i}"><span>${t}</span></a>`).join('');
 assert.equal(discoverMonthlyUrls(html,now).length,3);
 const global=monthlyEdition(titles[1],now);assert.equal(global.edition,'global');assert.equal(global.month,'2026-10');assert.equal(global.saleStart,'2026-10-12');
 assert.equal(monthlyEdition(titles[2],now).edition,'small');
 assert.throws(()=>dataUrl('https://evil.cloudfront.net/data.json'));
 assert.ok(dataUrl('https://d22c6ea6lqg2pi.cloudfront.net/UNDERBEAN/UNDERBEAN.json'));
 const fixture='<meta property="og:title" content="'+titles[1]+' - 언스페셜티 몰"><usf-general-price-list rel="https://unspecialty-community-bucket.s3.ap-northeast-2.amazonaws.com/LOQUAT/LOQUAT.json">';
 const metadata=parseSourceHtml(fixture,'https://unspecialty.com/product/detail.html?product_no=930',now);
 const product=normalizeMonthlySource(metadata,{items:[{name:'Coffee',type:'single origin',openAt:0,details:{specs:[]}}]},new Date('2026-10-19T01:00:00Z'));
 assert.equal(product.items[0].openDate,'2026-10-12');assert.equal(product.items[0].availability,'ended');
});

 test('November title with sale period inside brackets preserves roastery', () => {
 const html='<meta property="og:title" content="[11월 커피 월픽 (11/1~11/30)] 비로소커피 - 언스페셜티 몰"><usf-general-price-list rel="https://unspecialty-community-bucket.s3.ap-northeast-2.amazonaws.com/BIROSO/BIROSO.json">';
 const metadata=parseSourceHtml(html,'https://unspecialty.com/product/detail.html?product_no=944',new Date('2026-11-01T00:00:00Z'));
 assert.equal(metadata.roastery,'비로소커피'); assert.equal(metadata.month,'2026-11');
 assert.equal(metadata.saleStart,'2026-11-01'); assert.equal(metadata.saleEnd,'2026-11-30');
 });

test('special monthly picks are recognised by their own title and sale dates',()=>{
 const now=new Date('2026-11-20T01:00:00Z');
 for (const title of ['[11월 커피 스페셜 월픽] 어느 로스터리 (11/20~11/30)','[스페셜 월픽] 어느 로스터리 (11/20~11/30)','[11월 스페셜 커피 월픽] 어느 로스터리 (11/20~11/30)']) {
  const e=monthlyEdition(title,now); assert.equal(e.edition,'special',title); assert.equal(e.month,'2026-11'); assert.equal(e.saleStart,'2026-11-20'); assert.equal(e.saleEnd,'2026-11-30');
 }
 assert.equal(monthlyEdition('[11월 커피 월픽] 정규 (11/1~11/30)',now).edition,'regular');
 assert.throws(()=>monthlyEdition('[11월 스페셜 머신 월픽] 도구',now));
 const html=['[11월 커피 월픽] 정규 (11/1~11/30)','[11월 커피 스페셜 월픽] 스페셜 (11/20~11/30)','[10월 커피 스페셜 월픽] 지난달 (10/20~10/31)'].map((t,i)=>`<a href="/product/detail.html?product_no=${950+i}"><span>${t}</span></a>`).join('');
 assert.equal(discoverMonthlyUrls(html,now).length,2);
});

test("a shipping date in the page text never changes the pick year", () => {
  const html = '<meta property="og:title" content="[글로벌 월픽 (12/24~12/30)] Market Lane Coffee - 언스페셜티 몰"><usf-general-price-list rel="https://unspecialty-community-bucket.s3.ap-northeast-2.amazonaws.com/MARKETLANE/MARKETLANE.json">통관 절차를 거쳐 2027년 1/14(목)부터 출고';
  const metadata = parseSourceHtml(html, "https://unspecialty.com/product/detail.html?product_no=1269", new Date("2026-12-27T03:00:00Z"));
  assert.equal(metadata.month, "2026-12");
  assert.equal(metadata.saleStart, "2026-12-24");
  assert.equal(metadata.saleEnd, "2026-12-30");
});
test("sale periods and openings that cross New Year keep the right years", () => {
  const title = "[글로벌 월픽 (12/31~1/6)] Roaster";
  for (const now of ["2026-12-31T03:00:00Z", "2027-01-02T03:00:00Z"]) {
    const edition = monthlyEdition(title, new Date(now));
    assert.deepEqual([edition.month, edition.saleStart, edition.saleEnd], ["2026-12", "2026-12-31", "2027-01-06"], now);
  }
  assert.equal(monthlyEdition("[1월 커피 월픽 (1/1~1/31)] Roaster", new Date("2026-12-31T16:00:00Z")).month, "2027-01");
  const product = normalizeMonthlySource(
    { ...monthlyEdition(title, new Date("2026-12-31T03:00:00Z")), sourceUrl: "https://unspecialty.com/product/detail.html?product_no=1" },
    { items: [{ name: "[1.3 오픈] #1 Coffee", type: "single origin", openAt: 1 }] },
    new Date("2026-12-31T03:00:00Z"),
  );
  assert.equal(product.items[0].openDate, "2027-01-03");
  assert.equal(product.items[0].availability, "upcoming");
});
test("both vendor labels for the roast point fill roast and the dark flag", () => {
  const roastOf = (label, value) => normalizeMonthlySource(
    { ...monthlyEdition("[1월 커피 월픽 (1/1~1/31)] Roaster", new Date("2027-01-01T03:00:00Z")), sourceUrl: "https://unspecialty.com/product/detail.html?product_no=1" },
    { items: [{ name: "#1 Coffee", type: "single origin", details: { specs: label ? [{ label, value }] : [] } }] },
    new Date("2027-01-01T03:00:00Z"),
  ).items[0];
  for (const label of ["로스팅 포인트", "로스팅"]) {
    assert.deepEqual([roastOf(label, "Dark #50").roast, roastOf(label, "Dark #50").darkRoast], ["Dark #50", true], label);
    assert.equal(roastOf(label, "Light #110").darkRoast, false, label);
  }
  assert.equal(roastOf().roast, "");
});
