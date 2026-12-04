# 由 i18n-keys.json 生成「翻譯對照表」xlsx（Claude 每次加新 key 後重跑）
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
src = sys.argv[1] if len(sys.argv) > 1 else 'i18n-keys.json'
out = sys.argv[2] if len(sys.argv) > 2 else 'ConcenMate-翻譯對照表.xlsx'
rows = json.load(open(src, encoding='utf-8'))
CAT = {'nav':'選單','auth':'登入／註冊','profile':'個人檔案','room':'視訊溫習室','stream':'Study with me','push':'推送通知',
       'native':'手機 App','srv':'伺服器錯誤訊息','admin':'管理後台','tutor':'導師','home':'主頁','gacha':'扭蛋機','verify':'身份驗證','chat':'聊天',
       'social':'書伴廣場','diary':'溫習日記','rank':'排行榜','qa':'疑難解答區','notes':'教材中心','common':'通用','pushsrv':'推送通知（伺服器）'}
def status(r):
    if not r['inDict']: return '未入字典（只有中文）'
    m = [n for n,k in (('英文','en'),('廣東話','yue')) if not r[k]]
    return '完整' if not m else '缺' + '、'.join(m)
wb = Workbook(); ws = wb.active; ws.title = '翻譯'
head = ['繁體中文（書面語）','English','廣東話','狀態','審閱意見','分類','Key（程式用）']
ws.append(head)
rows.sort(key=lambda r: (r['inDict'], r['key']))
for r in rows:
    p = r['key'].split('.')[0]
    if r['key'].startswith('push.server.'): p = 'pushsrv'
    ws.append([r['zh'], r['en'], r['yue'], status(r), None, CAT.get(p, p), r['key']])
for c in ws[1]:
    c.font = Font(bold=True); c.fill = PatternFill('solid', fgColor='F3F3F3')
for col, w in zip('ABCDEFG', (36, 36, 30, 18, 28, 14, 30)):
    ws.column_dimensions[col].width = w
for row in ws.iter_rows(min_row=2, max_col=3):
    for c in row: c.alignment = Alignment(wrap_text=True, vertical='top')
ws.freeze_panes = 'A2'
g = wb.create_sheet('使用說明')
for line in [
 ['用途','列出 App／網站所有已納入多語言字典（js/i18n.js）的句子，方便找人檢視翻譯。'],
 ['狀態','完整＝三種語言都有；缺英文／缺廣東話＝該語言暫時顯示繁體中文；未入字典＝程式有用到但字典未有，所有語言都只顯示中文。'],
 ['審閱意見','檢視的人可在此欄寫意見，例如建議改用的字眼。'],
 ['新增語言','在右邊加一欄（例如「簡體中文」），交給譯者填寫，再交 Claude 寫入程式。'],
 ['注意','網站仍有部分文字直接寫在程式內、未納入字典，所以不會在此表出現；日後逐步搬入字典後會自動加入。'],
 ['更新','每次 Claude 新增或修改句子，都會重新匯出此表。'],
]: g.append(line)
g.column_dimensions['A'].width = 12; g.column_dimensions['B'].width = 90
for c in g['A']: c.font = Font(bold=True)
for c in g['B']: c.alignment = Alignment(wrap_text=True, vertical='top')
wb.save(out); print('rows', len(rows))
