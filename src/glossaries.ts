// Keep the original lists separate to recognize untouched groups in saved vocabularies.
export const glossaries = [
  {
    en: "Software development",
    zh: "软件开发",
    legacy:
      "GitHub | 2 | git hub\nTypeScript | 2 | type script\nNode.js | 2 | node js\nKubernetes\nPostgreSQL | 2 | postgres q l\n持续集成\n容器编排",
    entries: `JavaScript || java script
GitLab || git lab
VS Code || v s code
React Native
Next.js || next js
Vue.js || vue js
GraphQL || graph q l
WebAssembly || web assembly
SQLite || s q lite
MySQL || my sql
npm || n p m
pnpm || p n p m
依赖注入
单元测试
端到端测试
垃圾回收
异步迭代器`,
  },
  {
    en: "Artificial intelligence",
    zh: "人工智能",
    legacy:
      "OpenAI | 2 | open ai\nChatGPT | 2 | chat g p t, chat gpt\nDeepSeek | 2 | deep seek\nLLM | 2 | l l m\n大语言模型\n向量数据库\n检索增强生成",
    entries: `Claude Code
Gemini
Qwen
Codex
PyTorch || py torch
Hugging Face
LangChain || lang chain
RAG || r a g
MCP || m c p
LoRA || l o r a
多模态
提示词
上下文窗口
推理模型
注意力机制
模型蒸馏
强化学习`,
  },
  {
    en: "Finance",
    zh: "金融",
    legacy:
      "ETF | 2 | e t f\nEBITDA\nNasdaq\n现金流\n市盈率 | 2 | 市赢率\n资产负债表\n净资产收益率",
    entries: `S&P 500
IPO || i p o
EPS || e p s
ROE || r o e
CAGR || c a g r
年化收益率
市净率 || 市静率
净利润
毛利率
资产负债率
自由现金流
资本开支
贴现率
基准利率
流动性风险
指数基金
最大回撤`,
  },
  {
    en: "Cloud & infrastructure",
    zh: "云计算与运维",
    entries: `Docker
K8s || k 8 s
Helm
Terraform || terra form
Cloudflare || cloud flare
AWS || a w s
Azure
Nginx || engine x
Redis
Prometheus
Grafana
DevOps || dev ops
CDN || c d n
DNS || d n s
HTTPS || h t t p s
负载均衡
反向代理
可观测性
弹性伸缩
灰度发布
故障转移
对象存储
分布式追踪
边缘计算`,
  },
  {
    en: "Product & design",
    zh: "产品与设计",
    entries: `Figma
Sketch
Framer
ProtoPie || proto pie
Photoshop || photo shop
Illustrator
UI || u i
UX || u x
PRD || p r d
MVP || m v p
SaaS || s a a s
用户旅程
用户画像
可用性测试
信息架构
交互原型
设计系统
设计规范
组件库
响应式布局
无障碍设计
视觉层级
高保真原型
需求评审`,
  },
  {
    en: "Marketing & commerce",
    zh: "营销与电商",
    entries: `Shopify
TikTok || tik tok
YouTube || you tube
Instagram
SEO || s e o
SEM || s e m
GMV || g m v
ROI || r o i
CTR || c t r
CPC || c p c
CPM || c p m
SKU || s k u
转化率
点击率
复购率
客单价
获客成本
投放渠道
私域流量
直播带货
跨境电商
品牌曝光
归因分析
购物车`,
  },
  {
    en: "Audio & video",
    zh: "音视频制作",
    entries: `Final Cut Pro
Premiere Pro
After Effects
DaVinci Resolve || da vinci resolve
Logic Pro
Audition
OBS Studio || o b s studio
FFmpeg || f f m peg
AAC || a a c
HDR || h d r
画外音
关键帧 || 关键针
帧率 || 桢率
采样率
比特率
混音
降噪
响度
分镜脚本
多机位
非线性剪辑
色彩空间
字幕轨
音频波形`,
  },
  {
    en: "Office & projects",
    zh: "办公与项目管理",
    entries: `Microsoft 365
PowerPoint || power point
OneNote || one note
OneDrive || one drive
Google Docs
Notion
Slack
Jira
Confluence
Trello
OKR || o k r
KPI || k p i
项目里程碑
会议纪要 || 会议记要
待办事项
责任人
交付日期
验收标准
迭代计划
项目排期
风险评估
资源分配
跨部门协作
复盘报告`,
  },
  {
    en: "Data & analytics",
    zh: "数据分析",
    entries: `Python
NumPy || num py
pandas
Jupyter
Tableau
Power BI || power b i
BigQuery || big query
ClickHouse || click house
SQL || s q l
ETL || e t l
数据仓库
数据湖
数据可视化
数据清洗
时间序列
漏斗分析
置信区间
回归分析
留存率
活跃用户
同比增长
环比增长
标准差
相关系数`,
  },
  {
    en: "Legal & compliance",
    zh: "法律与合规",
    entries: `NDA || n d a
GDPR || g d p r
CCPA || c c p a
DPA || d p a
知识产权
著作权
商标权
专利权
商业秘密
保密协议
竞业限制
违约责任
不可抗力
合同履行
争议解决
诉讼时效
仲裁条款
法律效力
尽职调查
个人信息保护
数据合规
隐私政策
授权委托书
劳动合同`,
  },
  {
    en: "Education & research",
    zh: "教育与科研",
    entries: `Google Scholar
arXiv
LaTeX || la tex
Zotero
EndNote
DOI || d o i
ISBN || i s b n
课程大纲
教学目标
教学设计
学习成果
形成性评价
课题申报
研究方法
文献综述
参考文献
同行评审
学术期刊
研究假设
对照组
样本量
定性研究
定量研究
可重复性`,
  },
  {
    en: "Manufacturing & logistics",
    zh: "制造与物流",
    entries: `ERP || e r p
MES || m e s
WMS || w m s
BOM || b o m
RFID || r f i d
供应链
物料清单
采购订单
生产排程
精益生产
产能利用率
质量控制
良品率
安全库存
库存周转率
入库单
出库单
仓储管理
物流配送
运输成本
交货周期
末端配送
冷链运输
逆向物流`,
  },
];
