// Fictional demonstration data only. Nothing from the original private deployment.
const day=(offset)=>new Date(Date.now()+8*3600000+offset*86400000).toISOString().slice(0,10);
export function demoEntries(){return [
  {title:'提交项目结项报告',short_label:'结项报告',project:'示例项目',importance_score:94,confirmed_date:day(1),notes:'演示数据：整理总结和附件。',priority_reason:'重要交付，已有明确期限。'},
  {title:'确认下周演示安排',short_label:'演示安排',project:'示例项目',importance_score:76,urgency_floor:67,status:'waiting',blocker:'演示伙伴尚未回复。'},
  {title:'完善系统设计文档',short_label:'设计文档',project:'示例项目',importance_score:86,suggested_date:day(14)},
  {title:'阅读技术文章',short_label:'技术阅读',project:'学习',importance_score:64,urgency_floor:32},
  {title:'修正演示页面小问题',short_label:'页面修正',project:'示例项目',importance_score:70,suggested_date:day(4)},
  {title:'续借示例图书',short_label:'图书续借',project:'日常',importance_score:32,confirmed_date:day(2)},
  {title:'清理下载目录',short_label:'整理文件',project:'日常',importance_score:22,urgency_floor:18},
  {title:'更新个人项目主页',short_label:'项目主页',project:'个人项目',importance_score:55,suggested_date:day(10)},
  {title:'尝试新的笔记检索方式',kind:'idea',project:'探索',notes:'仅作为点子，不进入任务图。'}
];}
