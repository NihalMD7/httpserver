import http.client ,socket,sys,subprocess,time,unittest
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.join(HERE,"pypractice","finalhttpserver","httpserver.py")
PORT =8080

def ask(method,path):
    conn=http.client.HTTPConnection("127.0.0.1",PORT,timeout=2)
    try:
        conn.request(method,path)
        res=conn.getresponse()
        body=res.read().decode()
        return res.status,body
    finally:
        conn.close()

class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.proc=subprocess.Popen([sys.executable,SERVER]) 
        for _ in range(50):
            try:
                ask("GET","/")
                return
            except OSError:
                time.sleep(0.1)
        raise RuntimeError("server did not start")

    @classmethod
    def tearDownTest(cls):
        cls.proc.terminate() #what is cls and what is .proc
        cls.proc.wait()

    def test_home(self):
        self.assertEqual(ask("GET","/"),(200,"hello\n"))

    def test_not_found(self):
        status,_=ask("GET","/nope") #tell me how this empty _ works in this line 
        self.assertEqual(status,404)

    def test_bad_requst_line(self):
        s=socket.create_connection(("127.0.0.1",PORT),timeout=2)
        s.sendall(b"garbage\r\n\r\n")
        reply=s.recv(4096).decode()
        s.close()
        self.assertTrue(reply.startswith("HTTP/1.1 400"))

if __name__ == '__main__':
    unittest.main()

