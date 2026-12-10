# Crea il comando rapido "Per forma" (non firmato): passi, kcal attive e ultimo battito di oggi -> forma://salute?...
import plistlib, uuid
U=lambda: str(uuid.uuid4()).upper()
def health(tipo, latest=False):
    u=U()
    p={"UUID":u,"WFContentItemFilter":{"WFSerializationType":"WFContentPredicateTableTemplate","Value":{
        "WFActionParameterFilterPrefix":1,"WFContentPredicateBoundedDate":False,
        "WFActionParameterFilterTemplates":[
          {"Bounded":True,"Operator":4,"Property":"Type","Removable":False,"Values":{"Enumeration":tipo}},
          {"Bounded":True,"Operator":1002,"Property":"Start Date","Removable":True,"Values":{"Unit":4}}]}}}
    if latest: p.update({"WFContentItemSortProperty":"Start Date","WFContentItemSortOrder":"Latest First","WFContentItemLimitEnabled":True,"WFContentItemLimitNumber":1.0})
    else: p.update({"WFHKSampleFilteringGroupBy":"Day","WFHKSampleFilteringFillMissing":True})
    return u,{"WFWorkflowActionIdentifier":"is.workflow.actions.filter.health.quantity","WFWorkflowActionParameters":p}
up,a1=health("Steps"); uk,a2=health("Active Energy"); uf,a3=health("Heart Rate",True)
parts=[("forma://salute?passi=",up),("&kcal=",uk),("&fc=",uf)]
s="";att={}
for txt,u in parts:
    s+=txt; att["{%d, 1}"%len(s)]={"OutputUUID":u,"Type":"ActionOutput","OutputName":"Campioni di Salute"}; s+="￼"
ut=U()
a4={"WFWorkflowActionIdentifier":"is.workflow.actions.gettext","WFWorkflowActionParameters":{"UUID":ut,"WFTextActionText":{"WFSerializationType":"WFTextTokenString","Value":{"string":s,"attachmentsByRange":att}}}}
a5={"WFWorkflowActionIdentifier":"is.workflow.actions.openurl","WFWorkflowActionParameters":{"UUID":U(),"WFInput":{"WFSerializationType":"WFTextTokenAttachment","Value":{"OutputUUID":ut,"Type":"ActionOutput","OutputName":"Testo"}},"Show-WFInput":True}}
wf={"WFWorkflowClientVersion":"2605","WFWorkflowMinimumClientVersion":900,"WFWorkflowMinimumClientVersionString":"900",
 "WFWorkflowIcon":{"WFWorkflowIconStartColor":4292093695,"WFWorkflowIconGlyphNumber":59511},
 "WFWorkflowImportQuestions":[],"WFWorkflowTypes":[],"WFWorkflowInputContentItemClasses":[],"WFWorkflowHasShortcutInputVariables":False,
 "WFWorkflowActions":[a1,a2,a3,a4,a5]}
plistlib.dump(wf,open("Per forma.shortcut","wb"),fmt=plistlib.FMT_BINARY)
print(s.replace("￼","[V]"),att)
