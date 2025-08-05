
const jsonServer = require('json-server');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');

const server = jsonServer.create();
const router = jsonServer.router(path.join(__dirname, 'db.json'));
const middlewares = jsonServer.defaults();

const JWT_SECRET = 'your-super-secret-key-change-it';
const expiresIn = '1h';

server.use(bodyParser.json());
server.use(middlewares);

// Login endpoint
server.post('/auth/login', (req, res) => {
    const { email, password } = req.body;
    const db = JSON.parse(fs.readFileSync(path.join(__dirname, 'db.json'), 'UTF-8'));
    const { users } = db;
    const user = users.find(u => u.email === email && u.password === password);

    if (user) {
        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn });
        // eslint-disable-next-line no-unused-vars
        const { password, ...userWithoutPassword } = user;
        res.json({ token, user: userWithoutPassword });
    } else {
        res.status(401).json({ message: 'Invalid credentials' });
    }
});

// Middleware to protect routes
server.use((req, res, next) => {
    if (req.path === '/users/me') {
        const authHeader = req.headers.authorization;
        if (authHeader) {
            const token = authHeader.split(' ')[1];
            jwt.verify(token, JWT_SECRET, (err, decoded) => {
                if (err) {
                    return res.status(401).json({ message: 'Invalid token' });
                }
                const db = JSON.parse(fs.readFileSync(path.join(__dirname, 'db.json'), 'UTF-8'));
                const { users } = db;
                const user = users.find(u => u.id === decoded.id);
                if (user) {
                    // eslint-disable-next-line no-unused-vars
                    const { password, ...userWithoutPassword } = user;
                    req.user = userWithoutPassword; // Add user to request object
                    res.json(userWithoutPassword);
                } else {
                    res.status(404).json({ message: 'User not found' });
                }
            });
        } else {
            res.status(401).json({ message: 'Authorization header missing' });
        }
    } else {
        next();
    }
});

server.use(router);

server.listen(3001, () => {
    console.log('JSON Server with auth is running on port 3001');
});
