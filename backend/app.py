from flask import Flask
from config import Config
from extensions import db, jwt, socketio, migrate
# from flask_migrate import Migrate
from flask_cors import CORS

from routes.auth import auth_bp
from routes.moderator import moderator_bp
from routes.participant import participant_bp

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    # ✅ Robust CORS for REST API
    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        allow_headers=["Content-Type", "Authorization", "X-Requested-With"],
        methods=["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        supports_credentials=False,
    )

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    socketio.init_app(app)

    # Register socket handlers (ensures decorators run)
    import sockets.live_meeting

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(moderator_bp, url_prefix="/api/moderator")
    app.register_blueprint(participant_bp, url_prefix="/api/participant")

    return app
