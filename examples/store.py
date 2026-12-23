"""Simulated catalog integration. Run from the public project root."""
from getpass import getpass
from sdk.colorsense import Client
def review(client):
    sku=['coffee-01','garden-02']
    pairs=[('frontend/images/CS02a.jpg','frontend/images/CS02b.jpg','A white coffee cup on a wooden table.'),
           ('frontend/images/CS05a.jpg','frontend/images/CS05b.jpg','A garden pavilion beside a pond and a stone lantern.')]
    if client.ready():
        print('Sample',client.compare(*pairs[0])['winner'])
        for row in client.wait(client.batch(pairs))['results']:
            print(sku[row['index']-1],row.get('winner',row.get('code')),'Manual review required')
if __name__=='__main__':review(Client(input('Service origin: '),getpass('Invite: ')))
