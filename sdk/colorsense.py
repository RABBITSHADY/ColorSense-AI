"""Small synchronous client. Configure using a trusted service origin."""
from contextlib import ExitStack
from pathlib import Path
from time import sleep, monotonic
from urllib.parse import urlsplit
import requests

class Client:
    def __init__(self,origin,invite):
        u=urlsplit(origin)
        if (u.scheme!='https' and not (u.scheme=='http' and u.hostname in ('localhost','127.0.0.1','::1'))) or not u.hostname or u.username or u.query or u.fragment:
            raise ValueError('Use HTTPS or a loopback origin')
        self.base=origin.rstrip('/')
        self.session=requests.Session()
        self.session.trust_env=False
        self.session.headers.update(Authorization='Bearer '+invite)
    def _call(self,path,**options):
        for wait in (1,2,0):
            try:
                response=self.session.request('POST' if options else 'GET',self.base+'/api/'+path,
                    timeout=(4,35),allow_redirects=False,**options)
            except (requests.Timeout,requests.ConnectionError):
                if options or not wait:raise
                sleep(wait)
                continue
            if not options and response.status_code in (429,502,503,504) and wait:
                sleep(wait)
                continue
            if not 200<=response.status_code<300:
                raise RuntimeError(f"HTTP {response.status_code}, request {response.headers.get('X-Request-ID','unknown')}")
            return response
    def ready(self):return self._call('ready').json()['ready']
    def _pairs(self,endpoint,pairs):
        with ExitStack() as stack:
            files=[]
            for a,b,desc in pairs:
                for key,path in [('image_a',a),('image_b',b)]:
                    files.append((key,('input',stack.enter_context(Path(path).open('rb')))))
                files.append(('description',(None,desc)))
            return self._call('v1/'+endpoint,files=files).json()
    def compare(self,a,b,description):return self._pairs('compare',[(a,b,description)])
    def batch(self,pairs):
        if not 1<=len(pairs)<=3:raise ValueError('1 to 3 pairs per job')
        return self._pairs('batch',pairs)['task_id']
    def task(self,tid):
        if len(tid)!=32 or not tid.isalnum():raise ValueError('task id')
        return self._call('v1/tasks/'+tid).json()
    def wait(self,tid,seconds=105):
        deadline=monotonic()+seconds
        while monotonic()<deadline:
            d=self.task(tid)
            if d['status']=='done':return d
            sleep(.6)
        raise TimeoutError(tid)
