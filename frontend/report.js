// One-page, self-contained PDF. Render locally with the device's Chinese fonts.
function pdf(jpeg,w,h){
 const chunks=[],offsets=[0],enc=new TextEncoder()
 let pos=0
 function add(s){const b=typeof s==='string'?enc.encode(s):s;chunks.push(b);pos+=b.length}
 function obj(n,s){offsets.push(pos);add(n+' 0 obj\n'+s+'\nendobj\n')}
 add('%PDF-1.4\n')
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>')
 obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
 obj(3,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im 5 0 R >> >> /Contents 4 0 R >>')
 const cmd='q 595 0 0 842 0 0 cm /Im Do Q\n'
 obj(4,'<< /Length '+cmd.length+' >>\nstream\n'+cmd+'endstream')
 offsets.push(pos);add(`5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
 add(jpeg);add('\nendstream\nendobj\n')
 const x=pos
 add('xref\n0 6\n0000000000 65535 f \n')
 offsets.slice(1).forEach(v=>add(String(v).padStart(10,'0')+' 00000 n \n'))
 add('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF')
 return new Blob(chunks,{type:'application/pdf'})
}
export async function report(c){
 const cv=document.createElement('canvas');cv.width=1785;cv.height=2526
 const g=cv.getContext('2d');g.scale(1.5,1.5)
 const ink='#122540',blue='#185bd7',muted='#486078',gold='#ef8832'
 function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
 function text(s,x,y,size=25,col=ink,bold=false){g.fillStyle=col;g.font=(bold?'bold ':'')+size+'px "PingFang SC","Microsoft YaHei",sans-serif';g.fillText(s,x,y,1050)}
 const [a,b,l]=await Promise.all([c.image_a,c.image_b,'logo.svg'].map(async src=>{let im=new Image();im.src=src;await im.decode();return im}))
 rect(0,0,1190,1684,'white');rect(0,0,1190,10,blue)
 g.drawImage(l,66,54,56,56);text('ColorSense AI',136,96,36,ink,true)
 text(new Date().toLocaleString('zh-CN'),826,94,22,muted)
 text('图像色温偏好评估报告',66,188,50,ink,true)
 text('评估编号　'+(c.request_id||c.id)+'　 /　'+c.model,68,242,23,muted)
 for(let [i,im] of [a,b].entries()){
  const x=68+i*540,s=Math.min(514/im.width,338/im.height)
  rect(x,288,514,338,'#f2f5f9');g.drawImage(im,x+(514-im.width*s)/2,288+(338-im.height*s)/2,im.width*s,im.height*s)
  text('版本 '+(i?'B':'A'),x,670,26,ink,true)
 }
 text('共同场景描述',68,736,26,blue,true)
 let lines=[],line='';text('',0,0,24)
 for(let ch of c.description.replace(/\s+/g,' ')){
   if(g.measureText(line+ch).width>1048){lines.push(line);line=''}line+=ch
 }
 lines.push(line)
 lines.forEach((s,i)=>text(s,68,777+i*Math.min(32,320/lines.length),Math.min(24,295/lines.length),muted))
 const y=830+Math.min(320,lines.length*32)
 text(c.winner==='tie'?'模型偏好持平':'模型偏好版本 '+c.winner,68,y,38,ink,true)
 text(c.source==='live'?'实时推理　'+c.inference_ms+' ms':'当前结果来自模型对该案例的预先评估。',660,y,22,muted)
 rect(68,y+42,1054,23,gold);rect(68,y+42,c.probability_a*1054,23,blue)
 for(let [i,k] of ['a','b'].entries()){
  text(k.toUpperCase()+'　偏好概率 '+(100*c['probability_'+k]).toFixed(2)+'%',68+i*540,y+121,29,ink,true)
  text('原始得分　'+c['score_'+k].toPrecision(8),68+i*540,y+168,25,muted)
 }
 rect(68,1400,1054,2,'#dce4ef')
 text('复核说明',68,1458,26,ink,true)
 text('仅比较同一场景的两种调色。原始得分不能跨场景排名，偏好概率未经人群选择率校准。',68,1512,23,muted)
 text('本报告不测量物理色温。建议结合实物、品牌规范及人工意见复核后再定稿。',68,1555,23,muted)
 text('ColorSense AI     /     01',68,1630,21,blue,true)
 const data=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',.95))
 return pdf(new Uint8Array(await data.arrayBuffer()),cv.width,cv.height)
}
