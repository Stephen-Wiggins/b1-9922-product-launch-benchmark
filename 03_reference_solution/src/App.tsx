import React, { useEffect, useMemo, useState } from "react";
import modulesRaw from "./data/modules.json";
import editionsRaw from "./data/editions.json";
import paybackCurve from "./data/payback_curve.json";
import { calculateBuildPayback, EditionId, EnclosureId, MaterialPackId } from "./roi";

type Lang = "zh" | "en";
type RoutePath = "/" | "/specs" | "/configurator" | "/reserve";

interface ModuleItem {
  id: string;
  category: string;
  tier: string;
  metric: string;
  titleZh: string;
  titleEn: string;
  summaryZh: string;
  summaryEn: string;
  specSnippet: string;
}

interface EditionItem {
  id: EditionId;
  nameZh: string;
  nameEn: string;
  priceCny: number;
  featured: boolean;
  specsZh: string;
  specsEn: string;
}

const modules = modulesRaw as ModuleItem[];
const editions = editionsRaw as EditionItem[];

const CAT_ICON: Record<string, string> = {
  Motion: "/diagrams/module_motion.svg",
  Optics: "/diagrams/module_optics.svg",
  Thermal: "/diagrams/module_thermal.svg",
  Firmware: "/diagrams/module_firmware.svg"
};

function parseRoute(pathname: string): RoutePath {
  if (pathname === "/specs" || pathname === "/configurator" || pathname === "/reserve") return pathname;
  return "/";
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("vf_lang");
    return saved === "en" ? "en" : "zh";
  });
  const [route, setRoute] = useState<RoutePath>(() => parseRoute(window.location.pathname));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // URL synced state for /specs
  const initParams = new URLSearchParams(window.location.search);
  const [heroQuery, setHeroQuery] = useState("");
  const [specQuery, setSpecQuery] = useState(initParams.get("q") || "");
  const [specCat, setSpecCat] = useState(initParams.get("cat") || "ALL");
  const [specTier, setSpecTier] = useState(initParams.get("tier") || "ALL");
  const [activeModal, setActiveModal] = useState<ModuleItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>(["mod-uv-pulse-head"]);

  // Configurator state
  const [edition, setEdition] = useState<EditionId>("pro");
  const [enclosure, setEnclosure] = useState<EnclosureId>("enclosed");
  const [materialPack, setMaterialPack] = useState<MaterialPackId>("anodized");
  const [monthlyBatches, setMonthlyBatches] = useState<number>(20);

  // Reserve state
  const [fullPreorder, setFullPreorder] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [unitCount, setUnitCount] = useState("1");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [receiptCode, setReceiptCode] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem("vf_lang", lang);
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  useEffect(() => {
    const onPop = () => {
      const p = parseRoute(window.location.pathname);
      setRoute(p);
      const sp = new URLSearchParams(window.location.search);
      setSpecQuery(sp.get("q") || "");
      setSpecCat(sp.get("cat") || "ALL");
      setSpecTier(sp.get("tier") || "ALL");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const navigateTo = (target: RoutePath, params?: Record<string, string>) => {
    const url = new URL(window.location.href);
    url.pathname = target;
    url.search = "";
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v && v !== "ALL") url.searchParams.set(k, v);
      }
    }
    window.history.pushState({}, "", url.toString());
    setRoute(target);
    setMobileMenuOpen(false);
    if (target === "/specs") {
      setSpecQuery(params?.q ?? "");
      setSpecCat(params?.cat ?? "ALL");
      setSpecTier(params?.tier ?? "ALL");
    }
  };

  const syncSpecsUrl = (q: string, cat: string, tier: string) => {
    const url = new URL(window.location.href);
    url.pathname = "/specs";
    url.search = "";
    if (q.trim()) url.searchParams.set("q", q.trim());
    if (cat !== "ALL") url.searchParams.set("cat", cat);
    if (tier !== "ALL") url.searchParams.set("tier", tier);
    window.history.replaceState({}, "", url.toString());
  };

  const filteredModules = useMemo(() => {
    const q = specQuery.trim().toLowerCase();
    return modules.filter((m) => {
      if (specCat !== "ALL" && m.category !== specCat) return false;
      if (specTier !== "ALL" && m.tier !== specTier) return false;
      if (!q) return true;
      return `${m.id} ${m.titleZh} ${m.titleEn} ${m.summaryZh} ${m.summaryEn} ${m.specSnippet}`.toLowerCase().includes(q);
    });
  }, [specQuery, specCat, specTier]);

  const payback = useMemo(
    () => calculateBuildPayback({ edition, enclosure, materialPack, monthlyBatches }),
    [edition, enclosure, materialPack, monthlyBatches]
  );

  const exportBuildJson = () => {
    const payload = {
      brand: "VoltForge Studio",
      model: "VF-X1 Pro Launch Spec",
      edition,
      enclosure,
      materialPack,
      monthlyBatches,
      pinnedModules: pinnedIds,
      computed: payback
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `voltforge-${edition}-build-spec.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const submitReservation = (e: React.FormEvent) => {
    e.preventDefault();
    setReceiptCode(null);
    const trimmedName = contactName.trim();
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim());
    const unitsNum = Number(unitCount);
    if (!trimmedName) {
      setFormErr(lang === "zh" ? "请填写联系人姓名或工作室名称" : "Please enter contact name");
      return;
    }
    if (!emailOk) {
      setFormErr(lang === "zh" ? "请输入有效的联系邮箱格式" : "Please provide a valid email address");
      return;
    }
    if (!Number.isFinite(unitsNum) || unitsNum <= 0) {
      setFormErr(lang === "zh" ? "预订台数必须为大于 0 的正整数" : "Unit quantity must be greater than 0");
      return;
    }
    setFormErr(null);
    const code = `VF-2026-${String(1400 + Math.round(unitsNum) * 17).slice(0, 4)}`;
    setReceiptCode(code);
  };

  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);

  return (
    <div>
      <header className="site-header">
        <div className="header-inner">
          <button className="brand-btn" onClick={() => navigateTo("/")} data-testid="brand-btn">
            <img src="/diagrams/logo_voltforge.svg" alt="VoltForge logo" width={34} height={34} />
            <span>VoltForge VF-X1</span>
          </button>

          <nav className="nav-links" aria-label="Main navigation">
            <button className={`nav-btn ${route === "/" ? "active" : ""}`} onClick={() => navigateTo("/")}>{t("发布首页", "Launch")}</button>
            <button className={`nav-btn ${route === "/specs" ? "active" : ""}`} onClick={() => navigateTo("/specs")}>{t("规格目录", "Specs")}</button>
            <button className={`nav-btn ${route === "/configurator" ? "active" : ""}`} onClick={() => navigateTo("/configurator")}>{t("选配测算", "Configurator")}</button>
            <button className={`nav-btn ${route === "/reserve" ? "active" : ""}`} onClick={() => navigateTo("/reserve")}>{t("早鸟预售", "Reserve")}</button>
          </nav>

          <div className="header-actions">
            <button
              className="lang-btn"
              data-testid="lang-toggle"
              onClick={() => setLang((prev) => (prev === "zh" ? "en" : "zh"))}
            >
              {lang === "zh" ? "EN" : "ZH"}
            </button>
            <button
              className="hamburger-btn"
              data-testid="hamburger-btn"
              aria-label="Toggle Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              ☰
            </button>
          </div>
        </div>
        <div className={`mobile-drawer ${mobileMenuOpen ? "open" : ""}`} data-testid="mobile-drawer">
          <button className={`nav-btn ${route === "/" ? "active" : ""}`} onClick={() => navigateTo("/")}>{t("发布首页", "Launch")}</button>
          <button className={`nav-btn ${route === "/specs" ? "active" : ""}`} onClick={() => navigateTo("/specs")}>{t("规格目录", "Specs")}</button>
          <button className={`nav-btn ${route === "/configurator" ? "active" : ""}`} onClick={() => navigateTo("/configurator")}>{t("选配测算", "Configurator")}</button>
          <button className={`nav-btn ${route === "/reserve" ? "active" : ""}`} onClick={() => navigateTo("/reserve")}>{t("早鸟预售", "Reserve")}</button>
        </div>
      </header>

      <main className="main-wrap">
        {route === "/" && (
          <div>
            <section className="hero-panel">
              <div>
                <span className="hero-tag">{t("2026 旗舰新品发布 · 首批开放预订", "2026 Flagship Launch · Early Batch Open")}</span>
                <h1>{t("VoltForge VF-X1 Pro 桌面数控激光一体机", "VoltForge VF-X1 Pro Desktop CNC & UV Laser")}</h1>
                <p>
                  {t(
                    "一台桌面级全闭环工坊：集成 18,000 RPM 液冷铣削主轴与 40W 355nm 紫外冷光激光头，0.008mm 重复定位精度。",
                    "Unified desktop fabrication: 18,000 RPM liquid-cooled spindle paired with 40W 355nm UV laser and 0.008mm closed-loop repeatability."
                  )}
                </p>
                <div className="search-row">
                  <input
                    className="search-input"
                    data-testid="hero-search-input"
                    placeholder={t("检索子系统规格（如 355nm、spindle、hepa）", "Search subsystems (e.g. 355nm, spindle, hepa)")}
                    value={heroQuery}
                    onChange={(e) => setHeroQuery(e.target.value)}
                  />
                  <button
                    className="primary-btn"
                    data-testid="hero-search-btn"
                    onClick={() => navigateTo("/specs", { q: heroQuery.trim() })}
                  >
                    {t("查找规格", "Find Specs")}
                  </button>
                </div>
                <div className="chip-row">
                  {["355nm", "18000", "hepa"].map((tag) => (
                    <button key={tag} className="tag-chip" onClick={() => navigateTo("/specs", { q: tag })}>
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <img src="/diagrams/chassis_blueprint.svg" alt="VF-X1 Pro Chassis Blueprint" />
              </div>
            </section>

            <section className="kpi-grid">
              <div className="card">
                <p className="muted">{t("重复定位精度", "Repeatability")}</p>
                <p className="kpi-val">0.008 mm</p>
                <p className="muted">{t("20kHz 光栅尺双闭环", "20kHz glass-scale closed loop")}</p>
              </div>
              <div className="card">
                <p className="muted">{t("双模加工出力", "Hybrid Output")}</p>
                <p className="kpi-val">40W + 18k</p>
                <p className="muted">{t("355nm 紫外 + 液冷主轴", "355nm UV + Liquid Spindle")}</p>
              </div>
              <div className="card">
                <p className="muted">{t("烟尘净化拦截率", "HEPA Capture")}</p>
                <p className="kpi-val">99.95%</p>
                <p className="muted">{t("H13 室内桌用负压舱", "H13 sealed desktop airflow")}</p>
              </div>
              <div className="card">
                <p className="muted">{t("早鸟配置单已选组件", "Pinned Build Items")}</p>
                <p className="kpi-val" data-testid="pinned-count">{pinnedIds.length}</p>
                <p className="muted">{t("随选配 JSON 一同导出", "Included in spec JSON export")}</p>
              </div>
            </section>

            <section className="cat-grid">
              {[
                { key: "Motion", labelZh: "精密运动模组", labelEn: "Precision Motion", descZh: "直线伺服与阻尼底座", descEn: "Linear rails & damped cast" },
                { key: "Optics", labelZh: "激光与视觉光学", labelEn: "Laser & Vision Optics", descZh: "355nm 冷光与双目对焦", descEn: "355nm UV & fiducial vision" },
                { key: "Thermal", labelZh: "热管理与安全互锁", labelEn: "Thermal & Interlock", descZh: "液冷主轴与 HEPA 净化", descEn: "Liquid spindle & H13 scrubber" },
                { key: "Firmware", labelZh: "离线刀路与护航固件", labelEn: "Offline Kernel & Guard", descZh: "前瞻规划与声纹断刀保护", descEn: "STEP lookahead & chatter guard" }
              ].map((cat) => (
                <button key={cat.key} className="card cat-card" onClick={() => navigateTo("/specs", { cat: cat.key })}>
                  <img src={CAT_ICON[cat.key]} alt={cat.key} width={44} height={44} />
                  <div>
                    <strong>{lang === "zh" ? cat.labelZh : cat.labelEn}</strong>
                    <p className="muted">{lang === "zh" ? cat.descZh : cat.descEn}</p>
                  </div>
                </button>
              ))}
            </section>
          </div>
        )}

        {route === "/specs" && (
          <div>
            <h2>{t("工程子系统与规格目录", "Engineering Subsystems & Specs")}</h2>
            <div className="filter-bar">
              <input
                data-testid="specs-search-input"
                placeholder={t("筛选模块名称或参数代码", "Filter modules or snippet")}
                value={specQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpecQuery(val);
                  syncSpecsUrl(val, specCat, specTier);
                }}
              />
              <select
                data-testid="specs-cat-select"
                value={specCat}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpecCat(val);
                  syncSpecsUrl(specQuery, val, specTier);
                }}
              >
                <option value="ALL">{t("全部分类 (12)", "All Categories (12)")}</option>
                <option value="Motion">Motion</option>
                <option value="Optics">Optics</option>
                <option value="Thermal">Thermal</option>
                <option value="Firmware">Firmware</option>
              </select>
              <select
                data-testid="specs-tier-select"
                value={specTier}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpecTier(val);
                  syncSpecsUrl(specQuery, specCat, val);
                }}
              >
                <option value="ALL">{t("全部档位", "All Tiers")}</option>
                <option value="Standard">Standard</option>
                <option value="Studio">Studio</option>
              </select>
              <span className="muted" data-testid="specs-count">{t(`匹配 ${filteredModules.length} 项规格`, `${filteredModules.length} matching specs`)}</span>
            </div>

            <div className="modules-grid">
              {filteredModules.map((m) => (
                <article
                  key={m.id}
                  className="card module-card"
                  data-testid={`module-card-${m.id}`}
                  onClick={() => setActiveModal(m)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className={`pill ${m.tier === "Studio" ? "pill-studio" : ""}`}>{m.tier}</span>
                    <strong>{m.metric}</strong>
                  </div>
                  <h3 style={{ margin: "4px 0" }}>{lang === "zh" ? m.titleZh : m.titleEn}</h3>
                  <p className="muted">{lang === "zh" ? m.summaryZh : m.summaryEn}</p>
                </article>
              ))}
            </div>
          </div>
        )}

        {route === "/configurator" && (
          <div>
            <h2>{t("主机选配报价与 ROI 回本测算", "System Configurator & ROI Calculator")}</h2>
            <div className="config-layout">
              <div className="card">
                <div className="form-field">
                  <label>{t("主机版本", "Machine Edition")}</label>
                  <select data-testid="cfg-edition" value={edition} onChange={(e) => setEdition(e.target.value as EditionId)}>
                    <option value="core">VF-X1 Core (12,800 RMB)</option>
                    <option value="pro">VF-X1 Pro (19,600 RMB)</option>
                    <option value="lab">VF-X1 Lab (28,400 RMB)</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>{t("烟尘隔离仓", "Enclosure")}</label>
                  <select data-testid="cfg-enclosure" value={enclosure} onChange={(e) => setEnclosure(e.target.value as EnclosureId)}>
                    <option value="open">{t("开放工装台 (+0 RMB)", "Open Workbed (+0 RMB)")}</option>
                    <option value="enclosed">{t("H13 负压封闭仓 (+2,400 RMB)", "H13 Sealed Scrubber (+2,400 RMB)")}</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>{t("首发材料工艺包", "Launch Material Pack")}</label>
                  <select data-testid="cfg-pack" value={materialPack} onChange={(e) => setMaterialPack(e.target.value as MaterialPackId)}>
                    <option value="timber">{t("北美胡桃木与亚克力包 (+900 RMB)", "Hardwood & Acrylic (+900 RMB)")}</option>
                    <option value="anodized">{t("阳极氧化铝件与铜箔包 (+2,100 RMB)", "Anodized Alloy & Brass (+2,100 RMB)")}</option>
                    <option value="carbon">{t("航空碳纤板与复合工装 (+3,600 RMB)", "CFRP & Composite Fixtures (+3,600 RMB)")}</option>
                  </select>
                </div>
                <div className="form-field">
                  <label>{t(`月预计加工批次: ${monthlyBatches} 批`, `Monthly Output Batches: ${monthlyBatches}`)}</label>
                  <input
                    data-testid="cfg-batches"
                    type="range"
                    min={4}
                    max={60}
                    value={monthlyBatches}
                    onChange={(e) => setMonthlyBatches(Number(e.target.value))}
                  />
                </div>
                <button className="primary-btn" data-testid="export-json-btn" onClick={exportBuildJson}>
                  {t("导出配置单 JSON", "Export Build Spec JSON")}
                </button>
              </div>

              <div className="card">
                <div className="kpi-grid" style={{ marginTop: 0, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                  <div>
                    <p className="muted">{t("整机配置总价", "Build Total")}</p>
                    <p className="kpi-val" data-testid="cfg-total-price">{payback.totalPriceCny} RMB</p>
                  </div>
                  <div>
                    <p className="muted">{t("月预估净产出", "Monthly Net")}</p>
                    <p className="kpi-val" data-testid="cfg-monthly-net">{payback.monthlyNetCny} RMB</p>
                  </div>
                  <div>
                    <p className="muted">{t("预计回本周期", "Payback Period")}</p>
                    <p className="kpi-val" data-testid="cfg-payback-months">{payback.paybackMonths} {t("个月", "mo")}</p>
                  </div>
                </div>

                <h3 style={{ marginTop: 18 }}>{t("10 期批产累计收益 vs 硬件成本基线", "10-Period Cumulative Yield vs Hardware Cost Baseline")}</h3>
                <svg viewBox="0 0 560 220" width="560" height="220" data-testid="roi-svg" role="img" aria-label="ROI payback curve">
                  <rect x="0" y="0" width="560" height="220" rx="10" fill="#18181b" />
                  <line x1="44" y1="100" x2="532" y2="100" stroke="#fb923c" strokeWidth="2" strokeDasharray="6 4" data-testid="roi-baseline" />
                  <text x="48" y="92" fill="#fed7aa" fontSize="11">{`Breakeven: ${payback.totalPriceCny} RMB`}</text>
                  <polyline
                    fill="none"
                    stroke="#2dd4bf"
                    strokeWidth="3"
                    points={paybackCurve
                      .map((pt, i) => {
                        const x = 56 + i * 51;
                        const net = pt.revenueRatio * payback.monthlyNetCny * 1.4;
                        const ratio = Math.min(1.6, net / Math.max(1, payback.totalPriceCny));
                        const y = Math.round(188 - ratio * 88);
                        return `${x},${y}`;
                      })
                      .join(" ")}
                  />
                  {paybackCurve.map((pt, i) => {
                    const x = 56 + i * 51;
                    const net = pt.revenueRatio * payback.monthlyNetCny * 1.4;
                    const ratio = Math.min(1.6, net / Math.max(1, payback.totalPriceCny));
                    const y = Math.round(188 - ratio * 88);
                    return (
                      <g key={pt.month}>
                        <circle cx={x} cy={y} r="5" fill="#f97316" stroke="#ffffff" strokeWidth="1.5" className="roi-node" />
                        <text x={x} y="206" fill="#d4d4d8" fontSize="10" textAnchor="middle">{pt.month}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>
        )}

        {route === "/reserve" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <h2>{t("早鸟版本矩阵与优先排产登记", "Early-Bird Editions & Allocation Request")}</h2>
              <button
                className="secondary-btn"
                data-testid="billing-toggle"
                onClick={() => setFullPreorder((v) => !v)}
              >
                {fullPreorder
                  ? t("当前：全款早鸟直减 15%（切回定金预留）", "Active: Full Pre-Order -15% (Switch to Deposit)")
                  : t("当前：分批定金预留（切换全款 85 折）", "Active: Standard Deposit (Switch to -15% Full Pay)")}
              </button>
            </div>

            <div className="pricing-grid">
              {editions.map((ed) => {
                const shownPrice = fullPreorder ? Math.round(ed.priceCny * 0.85) : ed.priceCny;
                return (
                  <div key={ed.id} className={`plan-card ${ed.featured ? "featured" : ""}`} data-testid={`plan-card-${ed.id}`}>
                    <h3 style={{ marginTop: 0 }}>{lang === "zh" ? ed.nameZh : ed.nameEn}</h3>
                    <p className="kpi-val" data-testid={`plan-price-${ed.id}`}>{shownPrice} RMB</p>
                    <p className="muted">{lang === "zh" ? ed.specsZh : ed.specsEn}</p>
                  </div>
                );
              })}
            </div>

            <form className="card" onSubmit={submitReservation} noValidate style={{ maxWidth: 620 }}>
              <h3>{t("提交首批制造排产预约单", "Submit Batch-1 Allocation Reservation")}</h3>
              {formErr && <div className="error-banner" data-testid="form-error">{formErr}</div>}
              <div className="form-field">
                <label>{t("联系人 / 实验室名称", "Contact / Lab Name")}</label>
                <input data-testid="res-name" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Lin Studio" />
              </div>
              <div className="form-field">
                <label>{t("联系邮箱", "Contact Email")}</label>
                <input data-testid="res-email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="buyer@voltforge.exam" />
              </div>
              <div className="form-field">
                <label>{t("预订台数", "Units")}</label>
                <input data-testid="res-units" type="number" value={unitCount} onChange={(e) => setUnitCount(e.target.value)} />
              </div>
              <button className="primary-btn" type="submit" data-testid="res-submit">{t("生成排产确认回执", "Generate Allocation Receipt")}</button>
              {receiptCode && (
                <div className="success-banner" data-testid="res-receipt">
                  {t(`已生成合成预约回执编号：${receiptCode}（零真实支付/不传输外网）`, `Synthetic allocation receipt generated: ${receiptCode}`)}
                </div>
              )}
            </form>
          </div>
        )}
      </main>

      {activeModal && (
        <div
          className="modal-backdrop"
          data-testid="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveModal(null);
          }}
        >
          <div className="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="modal-title" style={{ margin: 0 }}>{lang === "zh" ? activeModal.titleZh : activeModal.titleEn}</h3>
              <button className="secondary-btn" data-testid="modal-close" onClick={() => setActiveModal(null)}>
                {t("关闭", "Close")}
              </button>
            </div>
            <p className="muted" style={{ marginTop: 10 }}>{lang === "zh" ? activeModal.summaryZh : activeModal.summaryEn}</p>
            <div className="code-box" style={{ margin: "14px 0" }}>
              <code>{activeModal.specSnippet}</code>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                className="secondary-btn"
                data-testid="copy-snippet-btn"
                onClick={() => {
                  navigator.clipboard?.writeText(activeModal.specSnippet).catch(() => {});
                  setCopiedId(activeModal.id);
                }}
              >
                {copiedId === activeModal.id ? t("已复制配置代码", "Copied Snippet") : t("复制配置代码", "Copy Snippet")}
              </button>
              <button
                className="primary-btn"
                data-testid="pin-module-btn"
                onClick={() => {
                  setPinnedIds((prev) => (prev.includes(activeModal.id) ? prev : [...prev, activeModal.id]));
                }}
              >
                {pinnedIds.includes(activeModal.id) ? t("已加入配置单", "Pinned to Build") : t("加入配置单", "Pin to Build")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
