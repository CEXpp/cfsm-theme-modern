import { computed, ref } from 'vue'

const siteDefaultLang = ref('auto')
const userLangOverride = ref('auto')

function detectBrowserLang() {
  if (typeof navigator === 'undefined') return 'zh'
  const raw = String(navigator.language || navigator.languages?.[0] || 'zh').toLowerCase()
  return raw.startsWith('zh') ? 'zh' : 'en'
}

export const activeLang = computed(() => {
  if (userLangOverride.value === 'zh' || userLangOverride.value === 'en') {
    return userLangOverride.value
  }
  if (siteDefaultLang.value === 'zh' || siteDefaultLang.value === 'en') {
    return siteDefaultLang.value
  }
  return detectBrowserLang()
})

export function syncHtmlLang() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = activeLang.value === 'en' ? 'en' : 'zh-CN'
}

export function setSiteDefaultLanguage(lang) {
  siteDefaultLang.value = lang === 'zh' || lang === 'en' ? lang : 'auto'
  syncHtmlLang()
}

export function setUserLanguageOverride(lang) {
  userLangOverride.value = lang === 'zh' || lang === 'en' ? lang : 'auto'
  syncHtmlLang()
}

const MESSAGES = {
  zh: {
    fleetTitle: '基础设施实时观测台',
    fleetSubtitle: 'Cloudflare Workers + D1 零刷库流式遥测',
    totalNodes: '节点总数',
    onlineNodes: '在线运行',
    offlineNodes: '离线告警',
    liveDownlink: '全局下行',
    liveUplink: '全局上行',
    totalTraffic: '累计吞吐',
    searchPlaceholder: '搜索节点名称、分组、区域、系统或标签… (按 / 聚焦)',
    clearSearch: '清空搜索',
    allGroups: '全部分组',
    allRegions: '全部区域',
    statusAll: '全部状态',
    statusOnline: '仅在线',
    statusOffline: '仅离线',
    viewBento: 'Bento 卡片',
    viewStrip: '紧凑条带',
    viewTable: '排序矩阵',
    sortDefault: '默认排序',
    sortCpu: 'CPU 负载',
    sortRam: '内存占用',
    sortNet: '实时总网速',
    sortName: '节点名称',
    online: '在线',
    offline: '离线',
    cpu: '处理器',
    ram: '内存',
    swap: '交换分区',
    disk: '存储容量',
    diskIo: '磁盘 I/O',
    gpu: 'GPU 加速卡',
    network: '实时速率',
    monthlyTraffic: '月度流量',
    totalCumulativeTraffic: '累计总流量',
    uptime: '在线时长',
    loadAvg: '系统负载',
    processes: '进程',
    connections: '连接数',
    carrierLatency: '线路延迟与丢包',
    latencyWindow: '最近窗口趋势',
    pingTab: '延迟 RTT',
    lossTab: '丢包率',
    timeout: '超时',
    quickPeek: '速览',
    openDetail: '完整遥测',
    backToFleet: '返回节点总览',
    themeStudio: '外观工作台',
    adminPanel: '管理后台',
    signIn: '管理员登录',
    wsLive: '实时流已连接',
    wsConnecting: '正在同步流…',
    wsPaused: '流已暂停（静态）',
    wsOffline: '连接重连中',
    wsHidden: '后台节能中',
    noServersTitle: '暂无匹配的服务器节点',
    noServersDesc: '请尝试调整筛选条件，或在管理后台添加探针节点。',
    loadErrorTitle: '遥测数据加载失败',
    retry: '重新加载',
    turnstileTitle: '安全人机验证',
    turnstileDesc: '当前站点已启用 Cloudflare Turnstile 保护，完成一次验证后凭证将自动缓存复用。',
    wsTimeoutTitle: '实时监控连接已达设定时长',
    wsTimeoutDesc: '为保护 Cloudflare Workers 与 D1 配额，单次实时连接已运行满设定时长并自动暂停。是否继续实时订阅？',
    wsContinue: '继续实时连接',
    wsStayStatic: '保持当前静态画面',
    studioTitle: 'PRISM 外观工作台',
    studioSubtitle: '个性化配置通过 POST /api/theme_options 安全存储于服务端',
    layoutMode: '默认视图布局',
    densityMode: '信息排版密度',
    densityCompact: '紧凑',
    densityComfortable: '均衡',
    densitySpacious: '舒展',
    colorScheme: '明暗色彩方案',
    schemeAuto: '跟随系统 / 站点',
    schemeLight: '浅色纸感',
    schemeDark: '深邃曜石',
    accentPalette: 'OKLCH 强调色板',
    accentIndigo: '曜石靛蓝',
    accentEmerald: '翡翠脉冲',
    accentAmber: '博朗琥珀',
    accentCrimson: '绯红信标',
    accentCyan: '冰川青蓝',
    accentGraphite: '极简石墨',
    surfaceGlass: '面板不透明度（适配自定义背景壁纸）',
    languagePref: '界面语言',
    langAuto: '跟随站点设置',
    cardModules: '卡片信息模块',
    modSparkline: '三网延迟/丢包趋势小图',
    modBilling: '价格与到期提醒徽章',
    modTraffic: '流量配额进度条',
    saveCloud: '保存配置到服务端',
    saving: '保存中…',
    savedSuccess: '已同步至服务端 theme_options',
    saveNeedAuth: '保存主题配置需要管理员登录权限，当前更改仅在本次会话预览生效。',
    resetDefaults: '恢复默认',
    close: '关闭',
    historyRange: '历史时间跨度',
    loginRequiredRange: '超过 24 小时历史需管理员登录',
    specsHeading: '硬件与运行环境',
    archKernel: '架构 / 内核',
    cpuModel: '处理器型号',
    ipStack: '网络协议栈',
    reportCadence: '上报间隔',
    billingCycle: '计费与周期',
    resetDayLabel: '流量重置日',
    everyMonthDay: '每月 {day} 日',
    readSpeed: '读取速率',
    writeSpeed: '写入速率',
    iopsLabel: '读写 IOPS',
    awaitUtil: '响应 / 繁忙度',
    tableCaption: '服务器实时状态与网络监控表',
    sortedStatus: '已按 {col} {dir} 排序，共 {count} 台节点',
    ascending: '升序',
    descending: '降序',
    versionUpdateAvailable: '发现新版本 Workers {latest}（当前 {current}）',
    detailNotFound: '未找到该服务器节点或无权访问'
  },
  en: {
    fleetTitle: 'Infrastructure Observatory',
    fleetSubtitle: 'Zero-D1-Waste Streaming Telemetry on Cloudflare Workers',
    totalNodes: 'Total Nodes',
    onlineNodes: 'Online',
    offlineNodes: 'Offline',
    liveDownlink: 'Global RX',
    liveUplink: 'Global TX',
    totalTraffic: 'Cumulative Traffic',
    searchPlaceholder: 'Filter by name, group, region, OS, or tag… (Press /)',
    clearSearch: 'Clear search',
    allGroups: 'All Groups',
    allRegions: 'All Regions',
    statusAll: 'All Status',
    statusOnline: 'Online Only',
    statusOffline: 'Offline Only',
    viewBento: 'Bento Grid',
    viewStrip: 'Horizon Strip',
    viewTable: 'Data Matrix',
    sortDefault: 'Default Order',
    sortCpu: 'CPU Load',
    sortRam: 'Memory Usage',
    sortNet: 'Live Throughput',
    sortName: 'Node Name',
    online: 'Online',
    offline: 'Offline',
    cpu: 'CPU',
    ram: 'Memory',
    swap: 'Swap',
    disk: 'Storage',
    diskIo: 'Disk I/O',
    gpu: 'GPU Accelerators',
    network: 'Throughput',
    monthlyTraffic: 'Monthly Quota',
    totalCumulativeTraffic: 'Total Cumulative',
    uptime: 'Uptime',
    loadAvg: 'Load Avg',
    processes: 'Procs',
    connections: 'Conns',
    carrierLatency: 'Carrier RTT & Packet Loss',
    latencyWindow: 'Recent Window Trend',
    pingTab: 'Latency (ms)',
    lossTab: 'Loss (%)',
    timeout: 'Timeout',
    quickPeek: 'Peek',
    openDetail: 'Full Studio',
    backToFleet: 'Back to Fleet',
    themeStudio: 'Theme Studio',
    adminPanel: 'Admin',
    signIn: 'Sign In',
    wsLive: 'Live Stream',
    wsConnecting: 'Connecting…',
    wsPaused: 'Paused (Static)',
    wsOffline: 'Reconnecting',
    wsHidden: 'Background Idle',
    noServersTitle: 'No Matching Nodes',
    noServersDesc: 'Try adjusting your search or filter criteria, or add nodes in Admin.',
    loadErrorTitle: 'Telemetry Load Error',
    retry: 'Retry',
    turnstileTitle: 'Human Verification',
    turnstileDesc: 'Cloudflare Turnstile is enabled on this instance. Complete once to cache your session token.',
    wsTimeoutTitle: 'Live Stream Session Timeout',
    wsTimeoutDesc: 'To conserve Cloudflare Workers & D1 quota, the live stream paused after reaching the configured timeout. Continue streaming?',
    wsContinue: 'Continue Live Stream',
    wsStayStatic: 'Keep Static Snapshot',
    studioTitle: 'PRISM Theme Studio',
    studioSubtitle: 'Persisted safely on the server via POST /api/theme_options',
    layoutMode: 'Default Fleet View',
    densityMode: 'Information Density',
    densityCompact: 'Compact',
    densityComfortable: 'Balanced',
    densitySpacious: 'Spacious',
    colorScheme: 'Color Scheme',
    schemeAuto: 'System / Site Default',
    schemeLight: 'Alabaster Light',
    schemeDark: 'Obsidian Dark',
    accentPalette: 'OKLCH Accent Spectrum',
    accentIndigo: 'Obsidian Indigo',
    accentEmerald: 'Emerald Pulse',
    accentAmber: 'Braun Amber',
    accentCrimson: 'Crimson Signal',
    accentCyan: 'Glacier Cyan',
    accentGraphite: 'Pure Graphite',
    surfaceGlass: 'Surface Opacity (for Custom Wallpaper)',
    languagePref: 'Interface Language',
    langAuto: 'Follow Site Config',
    cardModules: 'Card Telemetry Modules',
    modSparkline: '3-Net Latency / Loss Sparkline',
    modBilling: 'Billing & Expiry Badges',
    modTraffic: 'Traffic Quota Progress',
    saveCloud: 'Save to Server',
    saving: 'Saving…',
    savedSuccess: 'Saved to server theme_options',
    saveNeedAuth: 'Saving requires admin sign-in; changes remain active for this session.',
    resetDefaults: 'Reset Defaults',
    close: 'Close',
    historyRange: 'History Window',
    loginRequiredRange: 'Admin sign-in required for >24h history',
    specsHeading: 'Hardware & Environment',
    archKernel: 'Arch / Kernel',
    cpuModel: 'Processor',
    ipStack: 'IP Connectivity',
    reportCadence: 'Report Interval',
    billingCycle: 'Billing & Cycle',
    resetDayLabel: 'Quota Reset',
    everyMonthDay: 'Day {day} monthly',
    readSpeed: 'Read Speed',
    writeSpeed: 'Write Speed',
    iopsLabel: 'R/W IOPS',
    awaitUtil: 'Await / Util',
    tableCaption: 'Server Fleet Live Telemetry Matrix',
    sortedStatus: 'Sorted by {col} ({dir}), {count} nodes',
    ascending: 'ascending',
    descending: 'descending',
    versionUpdateAvailable: 'New Workers {latest} available (current {current})',
    detailNotFound: 'Server node not found or access denied'
  }
}

export function useI18n() {
  const t = (key, vars = null) => {
    const dict = MESSAGES[activeLang.value] || MESSAGES.zh
    let str = dict[key] ?? MESSAGES.zh[key] ?? key
    if (vars && typeof vars === 'object') {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(`{${k}}`, String(v))
      }
    }
    return str
  }

  return {
    lang: activeLang,
    t,
    setUserLanguageOverride
  }
}
