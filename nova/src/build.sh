#!/bin/bash
# usage: build.sh VERNAME VERCODE OUT_APK
export PYTHONPATH=/workspace/work/tvb/py
set -e
W=/workspace/projects/f24e2912-6fcc-4343-b81f-d641303ec139/work; B=/workspace/work/tvb; J=$B/jdk-17.0.21.1+2/bin; cd $B
python3 - "$1" "$2" <<'PY'
import pyaxml,struct,sys
from lxml import etree
d=open('/workspace/work/tvb/man/AndroidManifest.xml','rb').read(); axml,_=pyaxml.AXML.from_axml(d); xml=axml.to_xml()
A='{http://schemas.android.com/apk/res/android}'
xml.set(A+'versionName',sys.argv[1]); xml.set(A+'versionCode',sys.argv[2])
idx=list(xml).index(xml.find('uses-permission'))
for p in ['android.permission.SYSTEM_ALERT_WINDOW','android.permission.QUERY_ALL_PACKAGES','android.permission.BLUETOOTH_CONNECT']:
    e=etree.Element('uses-permission'); e.set(A+'name',p); xml.insert(idx+1,e)
# v1.6.1: phone calendar + exact alarms for routines, alarm/boot receiver
for p in ['android.permission.READ_CALENDAR','android.permission.WRITE_CALENDAR','android.permission.SCHEDULE_EXACT_ALARM','android.permission.USE_EXACT_ALARM']:
    e=etree.Element('uses-permission'); e.set(A+'name',p); xml.insert(idx+1,e)
app=xml.find('application'); rx=etree.SubElement(app,'receiver'); rx.set(A+'name','com.nova.agent.TvBridge$AlarmRx'); rx.set(A+'exported','false')
fl=etree.SubElement(rx,'intent-filter')
for a in ['android.intent.action.BOOT_COMPLETED','android.intent.action.MY_PACKAGE_REPLACED']:
    ae=etree.SubElement(fl,'action'); ae.set(A+'name',a)
r=pyaxml.AXML(); r.from_xml(xml); d=bytearray(r.pack()); off=8
while off<len(d):
    t,h,sz=struct.unpack('<HHI',d[off:off+8])
    if t==0x102:
        ac=struct.unpack('<H',d[off+28:off+30])[0]; ast=off+16+struct.unpack('<H',d[off+24:off+26])[0]
        for i in range(ac):
            a=ast+i*20
            if d[a+15]==18 and struct.unpack('<I',d[a+16:a+20])[0]==1: d[a+16:a+20]=b'\xff\xff\xff\xff'
    off+=sz
open('/workspace/work/tvb/man/AndroidManifest.fixed.xml','wb').write(d)
PY
rm -rf cls dexo sn so; mkdir cls dexo
$J/javac -source 8 -target 8 -nowarn -cp plat/android-34/android.jar -d cls $W/TvBridge.java 2>&1 | grep -i error || true
$J/java -cp android-14/lib/d8.jar com.android.tools.r8.D8 --release --min-api 24 --lib plat/android-34/android.jar --output dexo $(find cls -name "*.class")
$J/java -jar baksmali.jar d apk/classes.dex -o so; $J/java -jar baksmali.jar d dexo/classes.dex -o sn
rm -f so/com/nova/agent/TvBridge*.smali; cp sn/com/nova/agent/TvBridge*.smali so/com/nova/agent/
python3 /workspace/work/tvb/smali_hooks.py
$J/java -jar smali.jar a so -o classes.dex --api 24
python3 - <<'PY'
import zipfile
W='/workspace/projects/f24e2912-6fcc-4343-b81f-d641303ec139/work'; B='/workspace/work/tvb'
zi=zipfile.ZipFile(W+'/build/Nova-v1.5.3-tvfix.apk'); dst=B+'/unsigned.apk'
rep={'assets/www/index.html':open(W+'/index-patched.html','rb').read(),'assets/www/sw.js':open(W+'/v160c/sw.js','rb').read(),'classes.dex':open(B+'/classes.dex','rb').read(),'AndroidManifest.xml':open(B+'/man/AndroidManifest.fixed.xml','rb').read(),'res/mipmap-xxxhdpi-v4/ic_launcher.png':open(W+'/avatar-src/ic_launcher_new.png','rb').read()}
with open(dst,'wb') as f:
  zo=zipfile.ZipFile(f,'w')
  for i in zi.infolist():
    n=i.filename
    if n.startswith('META-INF/') and n.split('.')[-1] in ('SF','RSA','EC','MF'): continue
    ni=zipfile.ZipInfo(n, date_time=(1980,1,1,0,0,0)); ni.compress_type=i.compress_type
    if ni.compress_type==zipfile.ZIP_STORED:
      off=f.tell()+30+len(n.encode()); ni.extra=b'\x00'*((-off)%4)
    zo.writestr(ni,rep.get(n, zi.read(n)))
  import os
  have=set(i.filename for i in zi.infolist())
  for n,src in [('assets/www/avatars/devi.glb',W+'/avatars/devi.glb'),('assets/www/lib/lame/lame.min.js',W+'/v160c/lame.min.js')]:
    if n in have or not os.path.exists(src): continue
    ni=zipfile.ZipInfo(n, date_time=(1980,1,1,0,0,0)); ni.compress_type=zipfile.ZIP_STORED
    off=f.tell()+30+len(n.encode()); ni.extra=b'\x00'*((-off)%4)
    zo.writestr(ni,open(src,'rb').read())
  zo.close()
PY
PW=$(cat $W/keys/pass.txt); $J/java -jar android-14/lib/apksigner.jar sign --ks $W/keys/nova-hark.jks --ks-key-alias nova --ks-pass pass:$PW --key-pass pass:$PW --out $3 unsigned.apk
rm -f $3.idsig; $J/java -jar android-14/lib/apksigner.jar verify $3 && echo SIGNED_OK
