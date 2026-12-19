from PIL import Image, ImageDraw, ImageFont
import os

D = os.path.expanduser("~/workspace/goals/goal/files/gongzhonghao-2026-12-17")
BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"

INK = (51, 80, 107)       # dark slate blue-grey
MUTED = (110, 130, 148)
GREEN = (74, 116, 92)
RED = (168, 78, 66)

def font(path, size):
    return ImageFont.truetype(path, size)

def load(name):
    return Image.open(os.path.join(D, name)).convert("RGB")

def save(img, name):
    img.save(os.path.join(D, name), "JPEG", quality=92)
    print(name, img.size, os.path.getsize(os.path.join(D, name)))

# ---------- cover ----------
img = load("media-generation-minimalist-flat-line-illustrat-0-4b530c94-20bc-4d2e-a7f4-95f5d89de50a.webp")
d = ImageDraw.Draw(img)
d.text((130, 190), "感冒刚好就上强度", font=font(BOLD, 118), fill=INK)
d.text((130, 345), "冬训最容易栽在这一步", font=font(BOLD, 118), fill=INK)
d.line([(135, 530), (560, 530)], fill=(150, 170, 188), width=4)
d.text((130, 565), "呼吸道感染后恢复训练的完整拆解", font=font(REG, 52), fill=MUTED)
d.text((130, 660), "乔格体育俱乐部", font=font(REG, 44), fill=MUTED)
save(img, "cover.jpg")

# ---------- illus1 neck check ----------
img = load("media-generation-minimalist-flat-line-illustrat-0-63db9ca4-92c4-4d9c-91b2-09f770152004.webp")
d = ImageDraw.Draw(img, "RGBA")
d.text((70, 60), "脖子法则：能练与停练的分界线", font=font(BOLD, 54), fill=INK)

def block(x, y, title, lines, verdict, color):
    d.rounded_rectangle([x - 25, y - 25, x + 410, y + 258], radius=18,
                        fill=(255, 255, 255, 205), outline=(200, 212, 222, 255), width=2)
    d.ellipse([x, y + 12, x + 26, y + 38], fill=color)
    d.text((x + 42, y), title, font=font(BOLD, 50), fill=color)
    yy = y + 78
    for ln in lines:
        d.text((x, yy), ln, font=font(REG, 37), fill=INK)
        yy += 52
    d.text((x, yy + 6), verdict, font=font(BOLD, 38), fill=color)

block(60, 170, "脖子以上",
      ["流鼻涕 · 鼻塞 · 打喷嚏", "轻微咽痛，无发烧"],
      "→ 可尝试轻活动", GREEN)
block(60, 790, "脖子以下 / 全身",
      ["发烧 · 全身酸痛 · 乏力", "深咳 · 胸闷 · 肠胃不适"],
      "→ 停练，好了再恢复", RED)
d.text((1190, 655), "脖子分界线", font=font(REG, 34), fill=MUTED)
save(img, "illus1-neckcheck.jpg")

# ---------- illus2 four steps ----------
img = load("media-generation-minimalist-flat-line-illustrat-0-c2d9ccc8-9ffe-4606-8bfb-580fc7f546f9.webp")
d = ImageDraw.Draw(img, "RGBA")
d.text((80, 60), "恢复训练四步走", font=font(BOLD, 58), fill=INK)
d.text((80, 140), "每步观察24小时，症状反弹就退回上一步", font=font(REG, 40), fill=MUTED)

steps = [
    (120, 545, "1", "活动测试", ["退烧满24小时后", "轻活动10—15分钟"]),
    (420, 455, "2", "低强度恢复", ["量约为平时的50%", "只做有氧与技术"]),
    (660, 270, "3", "加量+中等强度", ["量恢复70%—80%", "节奏跑、亚极量速度"]),
    (1140, 165, "4", "恢复专项强度", ["间歇 · 最大速度", "大重量 · 完整跳跃"]),
]
for x, y, num, title, lines in steps:
    d.ellipse([x, y, x + 58, y + 58], fill=INK)
    tw = d.textlength(num, font=font(BOLD, 38))
    d.text((x + (58 - tw) / 2, y + 6), num, font=font(BOLD, 38), fill=(255, 255, 255))
    d.text((x + 74, y + 2), title, font=font(BOLD, 46), fill=INK)
    yy = y + 72
    for ln in lines:
        d.text((x + 74, yy), ln, font=font(REG, 37), fill=MUTED)
        yy += 50
save(img, "illus2-steps.jpg")

# ---------- illus3 warning signs ----------
img = load("media-generation-minimalist-flat-line-illustrat-0-271fd4c7-b15d-4b34-a6f6-3a07aebf5491.webp")
d = ImageDraw.Draw(img, "RGBA")
d.rounded_rectangle([855, 105, 1565, 1010], radius=22,
                    fill=(255, 255, 255, 200), outline=(200, 212, 222, 255), width=2)
d.text((905, 145), "出现这些信号", font=font(BOLD, 56), fill=RED)
d.text((905, 220), "停下来就医", font=font(BOLD, 56), fill=RED)
items = ["胸痛或胸闷", "心慌、心跳不规律", "气喘与强度明显不成比例",
         "头晕、眼前发黑、晕厥", "退烧后再次发烧", "咳嗽持续加重或久不好转",
         "静息心率连续多日明显偏高", "乏力与病情明显不匹配"]
yy = 330
for it in items:
    d.ellipse([908, yy + 14, 926, yy + 32], fill=RED)
    d.text((945, yy), it, font=font(REG, 41), fill=INK)
    yy += 68
d.text((905, yy + 18), "心肌炎只能靠医学检查排查", font=font(BOLD, 40), fill=INK)
d.text((905, yy + 78), "不要靠感觉硬撑", font=font(REG, 40), fill=MUTED)
save(img, "illus3-warning.jpg")
