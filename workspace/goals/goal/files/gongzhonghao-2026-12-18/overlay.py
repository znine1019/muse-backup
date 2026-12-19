from PIL import Image, ImageDraw, ImageFont
import os
D=os.path.expanduser("~/workspace/goals/goal/files/gongzhonghao-2026-12-18")
BOLD="/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
REG="/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
INK=(51,80,107); MUTED=(110,130,148)
def f(p,s): return ImageFont.truetype(p,s)
def load(n): return Image.open(os.path.join(D,n)).convert("RGB")
def save(img,n):
    img.save(os.path.join(D,n),"JPEG",quality=92); print(n,img.size,os.path.getsize(os.path.join(D,n)))
def panel(d,x,y,title,lines):
    d.rounded_rectangle([x-25,y-25,x+760,y+95+len(lines)*58],radius=18,fill=(255,255,255,215),outline=(200,212,222,255),width=2)
    d.text((x,y),title,font=f(BOLD,50),fill=INK)
    yy=y+80
    for ln in lines:
        d.text((x,yy),ln,font=f(REG,40),fill=INK); yy+=58

# cover: leg swing
img=load("media-generation-minimalist-flat-line-illustrat-0-be74e1d2-eeb1-42e7-8e9f-44d0436d0683.webp"); d=ImageDraw.Draw(img)
d.text((130,150),"天越冷，热身越不能省",font=f(BOLD,116),fill=INK)
d.line([(135,330),(560,330)],fill=(150,170,188),width=4)
d.text((130,370),"冬训热身的完整流程与常见误区",font=f(REG,54),fill=MUTED)
d.text((130,465),"乔格体育俱乐部",font=f(REG,44),fill=MUTED)
save(img,"cover.jpg")

# illus1 general warmup steps on jogging base
img=load("media-generation-minimalist-flat-line-illustrat-0-83ae3a9e-0137-4932-b4d8-83c0e46b3438.webp"); d=ImageDraw.Draw(img,"RGBA")
d.text((70,55),"冬训热身四段：由慢到快",font=f(BOLD,56),fill=INK)
panel(d,80,170,"① 一般性热身",["慢跑 8—12 分钟","微出汗、呼吸加快为准"])
panel(d,80,560,"② 动态活动",["摆腿 · 弓步转体 · 踢臀跑","每个动作 8—10 次"])
save(img,"illus1-steps.jpg")

# illus2 dynamic
img=load("media-generation-minimalist-flat-line-illustrat-0-3b7cde16-db39-46cc-9fdb-cdca6d0388fa.webp"); d=ImageDraw.Draw(img,"RGBA")
d.text((70,55),"③ 专项激活：贴近本节课内容",font=f(BOLD,56),fill=INK)
panel(d,1250,170,"按项目选",["100米：小步跑、高抬腿","800米：节奏跑片段","铅球：徒手推、轻球投","三级跳：低强度弹跳"])
save(img,"illus2-specific.jpg")

# illus3 acceleration
img=load("media-generation-minimalist-flat-line-illustrat-0-e28c6aa3-f623-47e7-8c31-eebff92aeb2d.webp"); d=ImageDraw.Draw(img,"RGBA")
d.text((70,55),"④ 渐进加速：不要第一组就拉满",font=f(BOLD,56),fill=INK)
panel(d,1250,170,"强度爬坡",["第1组 约70%","第2组 约80%—85%","第3组 约90%","身体发热、动作顺了再上强度"])
save(img,"illus3-ramp.jpg")
