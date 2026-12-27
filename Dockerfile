# Build the React app
FROM node:22-alpine AS frontend
WORKDIR /app
COPY react-app/package.json react-app/package-lock.json ./
RUN npm ci
COPY react-app/ ./
RUN npm run build

# Serve it together with the PHP backend
FROM php:8.3-apache
RUN docker-php-ext-install pdo_mysql && a2enmod headers
COPY docker/php.ini /usr/local/etc/php/conf.d/inkwell.ini
COPY --from=frontend /app/dist/ /var/www/html/
COPY backend/ /var/www/html/backend/
COPY docker/config.local.php /var/www/html/backend/config.local.php
RUN mkdir -p /var/www/html/uploads && chown -R www-data:www-data /var/www/html/uploads
