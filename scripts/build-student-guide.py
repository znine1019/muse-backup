# -*- coding: utf-8 -*-
"""生成《乔格训迹 · 学生使用教程 V1.6.5》DOCX。"""

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

PRIMARY = RGBColor(0x3B, 0x5B, 0xFF)
INK = RGBColor(0x0B, 0x12, 0x20)
MUTED = RGBColor(0x5A, 0x66, 0x78)
FONT = "微软雅黑"


def set_run_font(run, size=10.5, bold=False, color=INK, name=FONT):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    rpr = run._element.get_or_add_rPr()
    fonts = rpr.find(qn("w:rFonts"))
    if fonts is None:
        fonts = OxmlElement("w:rFonts")
        rpr.append(fonts)
    fonts.set(qn("w:eastAsia"), name)
    fonts.set(qn("w:ascii"), name)
    fonts.set(qn("w:hAnsi"), name)


def shade(cell, hex_color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_color)
    tc_pr.append(shd)


def h1(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(18)
    p.paragraph_format.space_after = Pt(8)
    run = p.add_run(text)
    set_run_font(run, size=15, bold=True, color=PRIMARY)
    # 底部细线
    p_pr = p._p.get_or_add_pPr()
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "E3E8EF")
    p_bdr.append(bottom)
    p_pr.append(p_bdr)
    return p


def h2(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run(text)
    set_run_font(run, size=12, bold=True, color=INK)


def para(doc, text, bold=False, color=INK, size=10.5, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.45
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, color=color)
    return p


def bullet(doc, text, bold_prefix=None):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.4
    if bold_prefix:
        r1 = p.add_run(bold_prefix)
        set_run_font(r1, bold=True)
    run = p.add_run(text)
    set_run_font(run)
    return p


def table(doc, headers, rows, widths=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0].cells
    for i, text in enumerate(headers):
        hdr[i].text = ""
        run = hdr[i].paragraphs[0].add_run(text)
        set_run_font(run, size=10, bold=True, color=INK)
        shade(hdr[i], "F5F7FA")
    for row in rows:
        cells = t.add_row().cells
        for i, text in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            p.paragraph_format.space_after = Pt(2)
            run = p.add_run(str(text))
            set_run_font(run, size=9.5)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)
    doc.add_paragraph()
    return t


def callout(doc, title, lines):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = t.rows[0].cells[0]
    shade(cell, "EEF0FF")
    cell.text = ""
    p = cell.paragraphs[0]
    run = p.add_run(title)
    set_run_font(run, size=11, bold=True, color=PRIMARY)
    for line in lines:
        p2 = cell.add_paragraph()
        p2.paragraph_format.space_after = Pt(2)
        p2.paragraph_format.line_spacing = 1.4
        r = p2.add_run(line)
        set_run_font(r, size=10)
    doc.add_paragraph()


def build(path):
    doc = Document()

    section = doc.sections[0]
    section.page_height = Cm(29.7)
    section.page_width = Cm(21.0)
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.4)
    section.right_margin = Cm(2.4)

    style = doc.styles["Normal"]
    style.font.name = FONT
    style.font.size = Pt(10.5)
    style.element.rPr.rFonts.set(qn("w:eastAsia"), FONT)

    # 封面区
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(40)
    p.paragraph_format.space_after = Pt(2)
    run = p.add_run("乔格训迹")
    set_run_font(run, size=26, bold=True, color=INK)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(10)
    run = p.add_run("学生使用教程")
    set_run_font(run, size=22, bold=True, color=PRIMARY)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(28)
    run = p.add_run("版本 V1.6.5　｜　适用对象：乔格体育俱乐部在训学生　｜　2026-12-06")
    set_run_font(run, size=10, color=MUTED)

    callout(
        doc,
        "先看这三句话",
        [
            "1. 姓名必须填本人真实姓名，昵称、网名、他人姓名一律会被驳回。",
            "2. 提交注册后要等教练审核，审核通过才能看到训练计划和成绩数据。",
            "3. 考勤（GPS 签到、请假申请）目前暂不开放，看到入口也先不要使用。",
        ],
    )

    h1(doc, "一、怎么进入")
    para(doc, "1. 打开微信，搜索小程序「乔格训迹」，或扫描教练发来的小程序码。")
    para(doc, "2. 首次进入会出现身份选择，点「学生」。")
    para(doc, "3. 按提示完成微信授权登录（系统只使用微信身份识别，不收集手机号）。")
    para(doc, "如果一直停在“加载中”，退出小程序重新进入一次；仍然不行就把截图发给教练。", color=MUTED)

    h1(doc, "二、第一次注册要填什么")
    table(
        doc,
        ["填写项", "怎么填", "注意"],
        [
            ["学生姓名", "本人真实姓名", "40 字以内，不能填昵称、网名或他人姓名；首尾空格会自动去掉"],
            ["性别", "男 / 女 / 未说明", "与本人一致"],
            ["出生日期", "年-月-日", "用于分组和年龄统计，填错请联系教练修改"],
            ["身高（厘米）", "当前身高", "后续可随时更新"],
            ["体重（千克）", "当前体重", "后续可随时更新"],
            ["主要训练项目", "如：100 米 800 米 三级跳 铅球", "按实际训练项目填写"],
            ["申请训练组", "有明确分组就选；不确定选「暂不申请训练组」", "由教练后续分配，不影响注册"],
        ],
        widths=[3.2, 5.4, 7.2],
    )

    h1(doc, "三、提交之后会发生什么")
    bullet(doc, "账号进入待审核状态，此时看不到训练计划、成绩和报告，这是正常的。", bold_prefix="待审核：")
    bullet(doc, "审核通过后会自动进入学生工作台，可以看到自己的数据。", bold_prefix="审核通过：")
    bullet(doc, "页面会显示驳回原因，按原因修改后可以重新提交。", bold_prefix="被驳回：")
    para(doc, "审核一般由教练集中处理，不需要重复提交，也不要换微信号重复注册。", color=MUTED)

    h1(doc, "四、工作台怎么看")
    bullet(doc, "显示个人最好成绩（PB）、今日训练安排和所属训练组。", bold_prefix="首屏：")
    bullet(doc, "点一下可以翻面，查看这条成绩的明细与审核时间。", bold_prefix="PB 卡片：")
    bullet(doc, "显示在页面上方，下拉可以刷新。", bold_prefix="数据更新时间：")
    para(doc, "暂时没有任何数据时，页面会显示空状态提示，等教练发布内容后再看。", color=MUTED)

    h1(doc, "五、各项功能怎么用")

    h2(doc, "1. 训练计划")
    para(doc, "查看教练为本训练组发布的训练安排，可按今日、本周、历史查看。只展示已发布的计划，草稿不会显示。")

    h2(doc, "2. 成绩申报")
    bullet(doc, "选择项目、填写成绩和完成日期后提交。")
    bullet(doc, "提交后是待审核，教练审核通过才会进入你的 PB 和排行榜。")
    bullet(doc, "计时类项目（100 米、800 米等）数值越小越好；跳跃、投掷类项目数值越大越好。")
    bullet(doc, "被驳回时会写明原因，按原因修改后重新提交即可。")

    h2(doc, "3. 成绩排行榜")
    bullet(doc, "只统计教练审核通过的正式成绩，未审核的不上榜。")
    bullet(doc, "同成绩并列排名，后续名次按规则跳号。")
    bullet(doc, "排行榜用于训练参考，不等于比赛名次。")

    h2(doc, "4. 运动报告")
    bullet(doc, "成绩趋势曲线：曲线向上 = 成绩更好（计时项目已按此规则处理，不必担心“线往下掉”）。")
    bullet(doc, "身体指标曲线：只反映身高体重数值变化，不代表好坏。")
    bullet(doc, "还可以看到体考目标与当前成绩的差距。")

    h2(doc, "5. 训练统计")
    para(doc, "按周期查看自己的成绩与训练负荷统计；数据不足时会明确提示“数据不完整”，不会给出误导性的名次。")

    h2(doc, "6. 训练反馈")
    para(doc, "每次训练后填写完成情况和主观用力程度（RPE 1—10）。同一场训练重复提交会更新，不会产生多条记录。")

    h2(doc, "7. 赛事意向与材料上传")
    bullet(doc, "选择教练发布的赛事，填写参赛项目。")
    bullet(doc, "可上传证明材料：支持 jpg / jpeg / png / pdf，每人每场赛事最多 3 份，每份不超过 10MB。")
    bullet(doc, "系统只做内部意向收集与材料汇总，正式报名由教练在赛事官方渠道办理；系统里的“审核通过”不等于官方报名成功。")

    h2(doc, "8. 通知")
    para(doc, "查看俱乐部与训练组通知，已读状态会自动记录。")

    h2(doc, "9. 个人档案")
    para(doc, "可以修改身高、体重、训练项目等信息；姓名如需更正，请联系教练在后台处理，不要自己反复提交。")

    h2(doc, "10. 亲子关联")
    para(doc, "需要家长查看你的训练情况时，在亲子关联里生成一次性邀请码发给家长，家长确认后由开发者核验。家长端只能查看，不能修改任何数据。")

    h1(doc, "六、重要：考勤功能暂不开放")
    callout(
        doc,
        "当前版本暂不开放考勤模块",
        [
            "包括 GPS 签到、请假申请、考勤统计与出勤率排行。",
            "即使首页或功能列表里出现「签到与请假」入口，也请不要用它签到。",
            "目前的出勤情况以教练线下记录为准。",
            "该功能开放时会由教练统一通知，不需要单独来问。",
            "除考勤外，训练计划、成绩申报、运动报告、赛事意向、通知等功能均可正常使用。",
        ],
    )

    h1(doc, "七、常见问题")
    table(
        doc,
        ["问题", "处理办法"],
        [
            ["提交时提示“服务器处理失败”", "稍等一会儿重试；连续失败请截图发给教练"],
            ["注册后看不到任何数据", "先确认是否已审核通过；通过后仍为空，说明教练还没发布内容"],
            ["姓名填错了", "联系教练在后台更正，不要重复注册"],
            ["换了微信号", "需要用新微信号重新注册并重新审核"],
            ["排行榜里没有我", "成绩未审核、项目不匹配或不在统计周期内"],
            ["成绩被驳回", "按驳回原因修改后重新提交"],
            ["曲线方向看不懂", "记住一句：曲线向上＝成绩更好"],
        ],
        widths=[6.0, 9.8],
    )

    h1(doc, "八、隐私与数据说明")
    bullet(doc, "你的姓名、身体数据、成绩与训练记录仅用于俱乐部内部训练管理。")
    bullet(doc, "系统不会把你的数据公开展示，排行榜只显示必要信息。")
    bullet(doc, "位置信息目前不采集（考勤未开放），开放后也只在签到时获取一次。")
    bullet(doc, "不会向第三方提供你的个人信息。")

    h1(doc, "九、需要帮助")
    para(doc, "遇到问题直接找你的教练，说明三件事即可快速定位：你的姓名、出在哪个页面、做了什么操作，能截图最好。")

    footer = section.footer
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fr = fp.add_run("乔格训迹 V1.6.5 · 学生使用教程")
    set_run_font(fr, size=8.5, color=MUTED)

    doc.save(path)
    print("saved", path)


if __name__ == "__main__":
    build(r"D:\乔格项目资料\学生端使用教程_V1.6.5.docx")
