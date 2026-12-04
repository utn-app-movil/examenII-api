class Product {

    constructor(data){

        this.id = data.id;

        this.nombre = data.nombre;

        this.categoria = data.categoria;

        this.precio = data.precio;

        this.cantidad = data.cantidad;

        this.fotoPath = data.fotoPath;
    }
}

module.exports = Product;