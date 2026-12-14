# Génère des listes fictives (personnes, entreprises, nouvelle version) à partir d'un échantillon de la base de test.
# Usage : python3 gen-list-data.py <échantillon.json> <dossier de sortie>
import openpyxl,json,sys,os
OUT=sys.argv[2];os.makedirs(OUT,exist_ok=True)
D=json.load(open(sys.argv[1]))
def save(fn,head,rows):
    wb=openpyxl.Workbook();ws=wb.active;ws.append(head);[ws.append(r) for r in rows];wb.save(os.path.join(OUT,fn))
P=D['people'];C=D['companies']
# liste de personnes : 6 connues (dont 2 par nom seul), 3 inconnues, colonnes supplémentaires
rows=[]
for i,p in enumerate(P[:6]):
    rows.append([p['prenom'],p['nom'],p['email'] if i<4 else '',p['societe'],'Tier '+str(1+i%2),'Oui' if i%2 else 'Non'])
rows+=[['Zoé','Fictive','zoe.fictive@exemple-test.be','Entreprise Imaginaire SA','Tier 1','Oui'],['Marc','Inventé','marc.invente@exemple-test.be','Société Test NV','Tier 2','Non'],['Lina','Exemple','','Démo Holding','Tier 1','Oui']]
save('Coder 2027.xlsx',['First name','Last name','Email','Company','Segment','Coder'],rows)
# v2 : on retire 2, change le segment d'1, ajoute 1
r2=[r[:] for r in rows if r[0] not in (P[0]['prenom'],'Marc')]
r2[0][4]='Tier 3'
r2.append([P[7]['prenom'],P[7]['nom'],P[7]['email'],P[7]['societe'],'Tier 2','Oui'])
save('Coder 2027 v2.xlsx',['First name','Last name','Email','Company','Segment','Coder'],r2)
# liste de sociétés
save('Top Corporate 2027.xlsx',['Company','Rank','Sector'],[[c,i+1,'Industry' if i%2 else 'Finance'] for i,c in enumerate(C[:8])]+[['Groupe Inexistant SA',99,'Retail']])
