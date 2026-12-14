# v1.6.0 smali hooks: TvBridge.intercept() first in both shouldInterceptRequest, TvBridge.onResult() first in onActivityResult
D='/workspace/work/tvb/so/com/nova/agent/'
def patch(f,old,new):
    s=open(D+f).read()
    if new in s: return
    assert s.count(old)==1,(f,old[:60]); open(D+f,'w').write(s.replace(old,new))
HOOK="""    invoke-static {%s}, Lcom/nova/agent/TvBridge;->intercept(Landroid/webkit/WebResourceRequest;)Landroid/webkit/WebResourceResponse;

    move-result-object v0

    if-eqz v0, :nm_skip

    return-object v0

    :nm_skip
"""
M3=".method public shouldInterceptRequest(Landroid/webkit/WebView;Landroid/webkit/WebResourceRequest;)Landroid/webkit/WebResourceResponse;\n    .registers "
patch('MainActivity$3.smali',M3+"3\n",M3+"4\n"+HOOK%'p2')
M5=".method public shouldInterceptRequest(Landroid/webkit/WebResourceRequest;)Landroid/webkit/WebResourceResponse;\n    .registers 3\n"
patch('MainActivity$5.smali',M5,M5+HOOK%'p1')
SUP="    invoke-super {p0, p1, p2, p3}, Landroid/app/Activity;->onActivityResult(IILandroid/content/Intent;)V\n"
patch('MainActivity.smali',SUP,SUP+"""
    invoke-static {p1, p2, p3}, Lcom/nova/agent/TvBridge;->onResult(IILandroid/content/Intent;)Z

    move-result v0

    if-eqz v0, :nm_res

    return-void

    :nm_res
""")
print("smali hooks ok")
